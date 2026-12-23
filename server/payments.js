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
  const manual = input.method === "upi";
  const mode = manual ? "upi" : paymentMode(env);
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
  const catalog = await load(env.DB);
  const payee = manual && upiPayee(catalog.db.settings, env, origin);
  if (manual && !payee)
    throw new Problem("UPI is unavailable. Refresh or contact the shop.", 409);
  const snap = custom ? { db: offerCatalog(custom) } : catalog,
    now = Date.now(),
    ref = token(),
    stamp = token();
  const order = validateOrder(snap.db, input, now);
  const expires = Math.floor(now / 1000) + (manual ? 900 : 1200);
  // Freeze the destination for this order even if store settings change later.
  if (manual) order.delivery.upi = payee;
  // No buyer notifications or contact fields. A losing concurrent request
  // must never distribute a link before the inventory transaction succeeds.
  const link = manual
    ? { id: "upi:" + ref }
    : await provider(env, "", {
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
    !manual &&
    (!/^plink_[a-zA-Z0-9]+$/.test(link.id) ||
      link.reference_id !== ref ||
      link.amount !== order.total ||
      link.currency !== "INR" ||
      link.status !== "created" ||
      link.expire_by !== expires ||
      !/^https:\/\/(?:[a-z0-9-]+\.)*(?:rzp\.io|rzp\.io\.in|razorpay\.com)\//i.test(
        link.short_url,
      ))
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
    if (!manual && e.status === 409)
      await provider(env, "/" + link.id + "/cancel", {}).catch(() => {});
    throw e;
  }
  return manual ? receipt(env, ref) : { ref, url: link.short_url };
}
export async function sync(env, order) {
  if (order.state !== "pending") return order;
  if (order.mode === "upi") {
    if (order.link.startsWith("utr:") || order.expires > Date.now())
      return order;
    return settle(env, order, "expired");
  }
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
  return settle(env, order, link.status);
}

// Both gateways share one inventory transition. Compare the previous payment
// reference as well as state so an expiry can never race a submitted UTR.
async function settle(env, order, state) {
  const paid = state === "paid",
    stamp = token();
  const update = (version) => {
    const sql = `UPDATE orders SET state=?,stamp=?,email=CASE WHEN ? THEN email END,
      delivery=CASE WHEN ? THEN delivery END,link=?
      WHERE ref=? AND state='pending' AND mode=? AND link=?`;
    const args = [
      state,
      stamp,
      +paid,
      +paid,
      order.mode === "upi" && !paid ? "closed:" + order.ref : order.link,
      order.ref,
      order.mode,
      order.link,
    ];
    return version == null
      ? env.DB.prepare(sql).bind(...args)
      : env.DB.prepare(
          sql + " AND EXISTS(SELECT 1 FROM catalog WHERE id=1 AND version=?)",
        ).bind(...args, version);
  };
  if (order.request_id) {
    const result = await update().run();
    if (!result.meta.changes) throw changed();
    return lookup(env, order.ref);
  }
  const snap = await load(env.DB);
  const lines = JSON.parse(order.lines);
  for (const { id } of lines) {
    const p = snap.db.items.find((x) => x.id === id);
    if (p?.checkout !== order.ref) {
      const latest = await lookup(env, order.ref);
      if (latest.state === state) return latest;
      throw changed();
    }
    delete p.checkout;
    p.until = 0;
  }
  if (paid)
    for (const { id } of lines) snap.db = change(snap.db, { type: "sold", id });
  await transition(env, snap, order.ref, stamp, update(snap.version));
  return lookup(env, order.ref);
}

export function upiPayee(settings, env, origin) {
  if (
    !settings.upiEnabled ||
    !settings.upiPrimary ||
    !settings.upiName ||
    origin !== env.SHOP_ORIGIN ||
    !/^https:\/\/[a-z0-9.-]+$/.test(origin)
  )
    return null;
  return {
    name: settings.upiName,
    primary: settings.upiPrimary,
    backup: settings.upiBackup || "",
  };
}

// orders.link is the UNIQUE provider reference. UPI holds start with upi:<ref>.
// The first submission atomically reserves utr:<12 digits> until rejection,
// including after approval, shipping and deletion of delivery details.
const reviewing = (o) =>
  o.mode === "upi" && o.state === "pending" && o.link.startsWith("utr:");
const validRef = (ref) => typeof ref === "string" && /^[a-f0-9]{32}$/.test(ref);
export async function submitUPI(env, { ref, utr, channel }, origin) {
  requireThat(
    origin === env.SHOP_ORIGIN && validRef(ref),
    "Reopen your original checkout.",
  );
  requireThat(
    typeof utr === "string" && /^\d{12}$/.test(utr) && !/^(\d)\1+$/.test(utr),
    "Enter the 12-digit UPI reference from your payment details.",
  );
  const row = await lookup(env, ref);
  requireThat(row?.mode === "upi", "Check your order number.");
  if (row.link === "utr:" + utr) return receipt(env, ref);
  const payee = JSON.parse(row.delivery)?.upi;
  if (row.state !== "pending" || reviewing(row) || row.expires <= Date.now()) {
    throw new Problem(
      "This payment window is closed. If you paid, contact support with your order number. Do not pay twice.",
      409,
    );
  }
  requireThat(
    channel === "primary" || (channel === "backup" && payee.backup),
    "Choose the UPI ID you paid.",
  );
  const submitted = Date.now();
  const r = await env.DB.prepare(
    `UPDATE OR IGNORE orders SET link=?,stamp=?,
    delivery=json_set(delivery,'$.upi.channel',?,'$.upi.submitted',?)
    WHERE ref=? AND state='pending' AND mode='upi' AND link=? AND expires>?`,
  )
    .bind(
      "utr:" + utr,
      token(),
      channel,
      submitted,
      ref,
      "upi:" + ref,
      submitted,
    )
    .run();
  if (!r.meta.changes && (await lookup(env, ref))?.link !== "utr:" + utr)
    throw new Problem(
      "This reference is already in use or the hold has ended. Check your order status or contact support before paying again.",
      409,
    );
  return receipt(env, ref);
}
export async function reviewCount(env) {
  return env.DB.prepare(
    "SELECT COUNT(*) AS count FROM orders WHERE mode='upi' AND state='pending' AND link LIKE 'utr:%'",
  ).first();
}
async function decide(env, action) {
  const row = await lookup(env, action.ref);
  if (!row || !reviewing(row) || row.link !== "utr:" + action.utr)
    throw new Problem("That order changed. Refresh your orders.", 409);
  await settle(env, row, action.type === "approve" ? "paid" : "cancelled");
}
export async function receipt(env, ref) {
  requireThat(
    typeof ref === "string" && /^[a-f0-9]{32}$/.test(ref),
    "Invalid order reference.",
  );
  const order = await lookup(env, ref);
  if (!order) throw new Problem("Order not found.", 404);
  const current = await sync(env, order);
  const { state, total, lines, mode, expires } = current;
  return {
    ref,
    state: reviewing(current) ? "review" : state,
    ...(mode === "upi" && state === "pending" && !reviewing(current)
      ? { payee: JSON.parse(current.delivery).upi }
      : {}),
    now: Date.now(),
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
  if (action && ["approve", "reject"].includes(action.type)) {
    requireThat(validRef(action.ref), "Invalid order.");
    await decide(env, action);
  } else if (action) {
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
    `SELECT ref,created,expires,mode,link,state,tracking,request_id,shipping,total,lines,CASE WHEN state IN ('paid','shipped') OR (mode='upi' AND link LIKE 'utr:%') THEN delivery END AS delivery FROM orders WHERE state IN ('paid','pending','shipped') OR (mode='upi' AND state IN ('cancelled','expired'))
    ORDER BY CASE WHEN mode='upi' AND state='pending' AND link LIKE 'utr:%' THEN 0 WHEN state='paid' THEN 1 WHEN state='pending' THEN 2 ELSE 3 END,CASE WHEN state='pending' AND link LIKE 'utr:%' THEN created END ASC,created DESC LIMIT 100`,
  ).all();
  return {
    sales: await env.DB.prepare(
      "SELECT COUNT(*) AS count,COALESCE(SUM(total),0) AS gross FROM orders WHERE mode IN ('live','upi') AND state IN ('paid','shipped')",
    ).first(),
    orders: results.map((o) => ({
      ...o,
      state: reviewing(o) ? "review" : o.state,
      link: o.mode === "upi" ? null : o.link,
      utr:
        o.mode === "upi" && o.link.startsWith("utr:") ? o.link.slice(4) : null,
      delivery: JSON.parse(o.delivery),
      lines: JSON.parse(o.lines),
    })),
    mode: paymentMode(env),
    upi: !!upiPayee((await load(env.DB)).db.settings, env, env.SHOP_ORIGIN),
  };
}
export async function reconcile(env) {
  const stale = await env.DB.prepare(
    "SELECT * FROM orders WHERE mode='upi' AND state='pending' AND link LIKE 'upi:%' AND expires<=? ORDER BY expires LIMIT 15",
  )
    .bind(Date.now())
    .all();
  for (const row of stale.results) {
    try {
      await sync(env, row);
    } catch {
      console.warn("UPI hold release deferred");
    }
  }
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
