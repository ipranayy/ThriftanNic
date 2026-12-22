import { buyerRequest } from "./customers.js";
import { offerCatalog } from "../src/requests.js";
import { Problem, requireThat, change } from "../src/store.js";
import { validateOrder } from "../src/checkout.js";
import { load } from "./catalog.js";

export function paymentMode(env) {
  const mode = env.RAZORPAY_MODE;
  return (mode === "test" || mode === "live") &&
    env.RAZORPAY_KEY_ID?.startsWith("rzp_" + mode + "_") &&
    env.RAZORPAY_KEY_SECRET &&
    env.RAZORPAY_WEBHOOK_SECRET &&
    /^https:\/\/[a-z0-9.-]+$/.test(env.SHOP_ORIGIN)
    ? mode
    : null;
}
async function provider(env, path = "", body) {
  if (!paymentMode(env))
    throw new Problem(
      "Online payment is unavailable. Please contact the shop.",
      503,
    );
  const res = await fetch("https://api.razorpay.com/v1/payment_links" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization:
        "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok)
    throw new Problem("Razorpay is unavailable. Please try again later.", 502);
  return res.json();
}
const token = () => crypto.randomUUID().replaceAll("-", "");
const lookup = (env, ref) =>
  env.DB.prepare("SELECT * FROM orders WHERE ref=?").bind(ref).first();
const changed = () =>
  new Problem("Inventory changed. Refresh your bag and try again.", 409);

// Both changes share a D1 transaction. The random stamp ensures that a losing
// writer cannot update the catalogue even if another writer settled this order.
async function transition(env, snap, ref, stamp, write) {
  const body = JSON.stringify(snap.db);
  if (new TextEncoder().encode(body).length > 1500000)
    throw new Problem("Contact the shop to complete your order.", 503);
  const catalog = env.DB.prepare(
    "UPDATE catalog SET version=version+1,body=? WHERE id=1 AND version=? AND EXISTS(SELECT 1 FROM orders WHERE ref=? AND stamp=?)",
  ).bind(body, snap.version, ref, stamp);
  const [a, b] = await env.DB.batch([write, catalog]);
  if (a.meta.changes !== 1 || b.meta.changes !== 1) throw changed();
}
export async function start(env, input, origin, buyer = null) {
  const mode = paymentMode(env);
  if (!mode || origin !== env.SHOP_ORIGIN)
    throw new Problem("Online checkout is unavailable on this domain.", 503);
  const custom = input.requestId
    ? await buyerRequest(env, buyer, input.requestId)
    : null;
  const email =
    env.RESEND_API_KEY && env.ORDER_FROM && input.email
      ? String(input.email).trim()
      : null;
  requireThat(
    !email ||
      (email.length <= 160 &&
        /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)),
    "Check your receipt email.",
  );
  const snap = custom ? { db: offerCatalog(custom) } : await load(env.DB),
    now = Date.now(),
    ref = token(),
    stamp = token();
  const order = validateOrder(snap.db, input, now);
  const expires = Math.floor(now / 1000) + 1200;
  // No buyer notifications or contact fields. A losing concurrent request
  // must never distribute a link before the inventory transaction succeeds.
  const link = await provider(env, "", {
    amount: order.total,
    currency: "INR",
    accept_partial: false,
    expire_by: expires,
    reference_id: ref,
    description: "THRIFTANNIC " + ref.slice(0, 10).toUpperCase(),
    notify: { sms: false, email: false },
    reminder_enable: false,
    callback_url: env.SHOP_ORIGIN + "/",
    callback_method: "get",
  });
  if (
    !/^plink_[a-zA-Z0-9]+$/.test(link.id) ||
    link.reference_id !== ref ||
    link.amount !== order.total ||
    link.currency !== "INR" ||
    link.status !== "created" ||
    link.expire_by !== expires ||
    !/^https:\/\/(?:[a-z0-9-]+\.)*(?:rzp\.io|rzp\.io\.in|razorpay\.com)\//i.test(
      link.short_url,
    )
  )
    throw new Problem("Unable to confirm the payment link.", 502);
  try {
    validateOrder(snap.db, input, Date.now());
    for (const p of snap.db.items)
      if (input.ids.includes(p.id)) {
        p.checkout = ref;
        p.until = expires * 1000;
      }
    const sql = `INSERT OR IGNORE INTO orders(ref,created,expires,state,mode,link,total,shipping,lines,delivery,stamp,buyer,request_id,email)
 SELECT ?,?,?,'pending',?,?,?,?,?,?,?,?,?,? WHERE EXISTS`;
    const values = [
      ref,
      now,
      expires * 1000,
      mode,
      link.id,
      order.total,
      order.shipping,
      JSON.stringify(order.lines),
      JSON.stringify(order.delivery),
      stamp,
      buyer,
      custom?.id || null,
      email,
    ];
    if (custom) {
      const result = await env.DB.prepare(
        sql +
          " (SELECT 1 FROM requests WHERE id=? AND buyer=? AND stage='accepted')",
      )
        .bind(...values, custom.id, buyer)
        .run();
      if (!result.meta.changes) throw changed();
    } else {
      const insert = env.DB.prepare(
        sql + " (SELECT 1 FROM catalog WHERE id=1 AND version=?)",
      ).bind(...values, snap.version);
      await transition(env, snap, ref, stamp, insert);
    }
  } catch (e) {
    // Only cancel links whose transaction definitely lost. Unknown outcomes
    // are reconciled by the signed webhook and scheduled checks.
    if (e.status === 409)
      await provider(env, "/" + link.id + "/cancel", {}).catch(() => {});
    throw e;
  }
  return { ref, url: link.short_url };
}
export async function sync(env, order) {
  if (order.state !== "pending") return order;
  if (order.mode !== paymentMode(env))
    throw new Problem("Payment mode changed. Contact the seller.", 503);
  const link = await provider(env, "/" + order.link);
  if (
    link.id !== order.link ||
    link.reference_id !== order.ref ||
    link.currency !== "INR" ||
    link.amount !== order.total
  )
    throw new Problem("Payment details need review.", 502);
  const paid = link.status === "paid" && link.amount_paid === order.total;
  const closed =
    ["expired", "cancelled"].includes(link.status) && link.amount_paid === 0;
  if (!paid && !closed) return order;
  if (order.request_id) {
    await env.DB.prepare(
      "UPDATE orders SET state=?, delivery=CASE WHEN ?='paid' THEN delivery ELSE NULL END,email=CASE WHEN ?='paid' THEN email ELSE NULL END WHERE ref=? AND state='pending'",
    )
      .bind(link.status, link.status, link.status, order.ref)
      .run();
    return lookup(env, order.ref);
  }
  const snap = await load(env.DB),
    stamp = token();
  const lines = JSON.parse(order.lines);
  for (const { id } of lines) {
    const p = snap.db.items.find((x) => x.id === id);
    if (p?.checkout !== order.ref) {
      const latest = await lookup(env, order.ref);
      if (latest.state !== "pending") return latest;
      throw changed();
    }
    delete p.checkout;
    p.until = 0;
  }
  if (paid)
    for (const { id } of lines) snap.db = change(snap.db, { type: "sold", id });
  const write = env.DB.prepare(
    `UPDATE orders SET state=?,stamp=?,email=CASE WHEN ?='paid' THEN email ELSE NULL END,delivery=CASE WHEN ?='paid' THEN delivery ELSE NULL END
 WHERE ref=? AND state='pending' AND EXISTS(SELECT 1 FROM catalog WHERE id=1 AND version=?)`,
  ).bind(link.status, stamp, link.status, link.status, order.ref, snap.version);
  await transition(env, snap, order.ref, stamp, write);
  return lookup(env, order.ref);
}
export async function receipt(env, ref) {
  requireThat(
    typeof ref === "string" && /^[a-f0-9]{32}$/.test(ref),
    "Invalid order reference.",
  );
  const order = await lookup(env, ref);
  if (!order) throw new Problem("Order not found.", 404);
  const { state, total, lines, mode, expires } = await sync(env, order);
  return {
    ref,
    state,
    total,
    mode,
    expires,
    ids: JSON.parse(lines).map((x) => x.id),
  };
}
export async function webhook(req, env) {
  const sig = req.headers.get("X-Razorpay-Signature") || "";
  if (
    !paymentMode(env) ||
    !/^[a-f0-9]{64}$/i.test(sig) ||
    Number(req.headers.get("content-length")) > 262144
  )
    throw new Problem("Invalid webhook.", 400);
  const data = await req.arrayBuffer();
  if (data.byteLength > 262144) throw new Problem("Request too large.", 413);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.RAZORPAY_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(sig.match(/../g), (x) => parseInt(x, 16));
  if (!(await crypto.subtle.verify("HMAC", key, bytes, data)))
    throw new Problem("Invalid webhook.", 400);
  const event = JSON.parse(new TextDecoder().decode(data));
  if (
    [
      "payment_link.paid",
      "payment_link.expired",
      "payment_link.cancelled",
    ].includes(event.event)
  ) {
    const link = event.payload?.payment_link?.entity;
    if (link?.reference_id) {
      const row = await lookup(env, link.reference_id);
      if (row && row.link === link.id) await sync(env, row);
    }
  }
  return { received: true };
}
export async function orders(env, action) {
  if (action) {
    requireThat(
      typeof action.ref === "string" && action.type === "ship",
      "Invalid action.",
    );
    const tracking = String(action.tracking || "").trim();
    requireThat(
      tracking.length <= 100,
      "Check the courier and tracking number.",
    );
    const r = await env.DB.prepare(
      "UPDATE orders SET tracking=?,state='shipped',shipped=? WHERE ref=? AND state='paid'",
    )
      .bind(tracking, Date.now(), action.ref)
      .run();
    if (!r.meta.changes)
      throw new Problem("Check the order status and refresh.", 409);
  }
  const { results } = await env.DB.prepare(
    `SELECT ref,created,expires,mode,link,state,tracking,request_id,shipping,total,lines,CASE WHEN state IN ('paid','shipped') THEN delivery END AS delivery FROM orders WHERE state IN ('paid','pending','shipped') ORDER BY CASE state WHEN 'paid' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,created DESC LIMIT 100`,
  ).all();
  return {
    sales: await env.DB.prepare(
      "SELECT COUNT(*) AS count,COALESCE(SUM(total),0) AS gross FROM orders WHERE mode='live' AND state IN ('paid','shipped')",
    ).first(),
    orders: results.map((o) => ({
      ...o,
      delivery: JSON.parse(o.delivery),
      lines: JSON.parse(o.lines),
    })),
    mode: paymentMode(env),
  };
}
export async function reconcile(env) {
  if (!paymentMode(env)) return;
  const { results } = await env.DB.prepare(
    "SELECT * FROM orders WHERE state='pending' AND mode=? AND created<? ORDER BY random() LIMIT 5",
  )
    .bind(paymentMode(env), Date.now() - 120000)
    .all();
  for (const row of results)
    try {
      await sync(env, row);
    } catch {
      console.warn("Payment reconciliation deferred");
    }
}
export async function prune(env) {
  await env.DB.prepare(
    "UPDATE orders SET delivery=NULL,email=NULL WHERE state='shipped' AND shipped<? AND delivery IS NOT NULL",
  )
    .bind(Date.now() - 60 * 86400000)
    .run();
  await env.DB.prepare(
    "DELETE FROM orders WHERE state IN ('expired','cancelled') AND created<?",
  )
    .bind(Date.now() - 7 * 86400000)
    .run();
}
