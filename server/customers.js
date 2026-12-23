import { Problem, requireThat } from "../src/store.js";
import { delivery } from "../src/checkout.js";
import { advance, details, mergeWishes, toggle } from "../src/requests.js";
const active = "state IN ('pending','paid','shipped')";
const orderStage =
  "CASE WHEN mode='upi' AND state='pending' AND link LIKE 'utr:%' THEN 'review' ELSE state END";
const query = `SELECT r.*, (SELECT ${orderStage} FROM orders WHERE request_id=r.id AND ${active}) as payment FROM requests r`;
const decode = (r) => ({
  id: r.id,
  created: r.created,
  stage: r.payment || r.stage,
  details: JSON.parse(r.details),
  offer: JSON.parse(r.offer),
});
export async function buyerRequest(env, buyer, id) {
  if (!buyer) throw new Problem("Sign in to view your requests.", 401);
  const row = await env.DB.prepare(query + " WHERE r.id=? AND r.buyer=?")
    .bind(id, buyer)
    .first();
  if (!row) throw new Problem("Request not found.", 404);
  return decode(row);
}
export async function privateImage(req, env, buyer, role, id) {
  const db = env.DB;
  if (!buyer) throw new Problem("Sign in to view requests.", 401);
  if (req.method === "GET") {
    const row = await db
      .prepare("SELECT mime,data FROM request_images WHERE id=? AND buyer=?")
      .bind(id, buyer)
      .first();
    if (!row) throw new Problem("Image not found.", 404);
    return new Response(new Uint8Array(row.data), {
      headers: {
        "Content-Type": row.mime,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }
  const mime = req.headers.get("content-type");
  requireThat(
    Number(req.headers.get("content-length")) <= 450000,
    "Photo too large.",
  );
  const bytes = await req.arrayBuffer(),
    b = new Uint8Array(bytes),
    head = new TextDecoder().decode(bytes.slice(0, 16));
  requireThat(
    b.length <= 450000 &&
      ((mime === "image/jpeg" &&
        b[0] === 255 &&
        b[1] === 216 &&
        b[2] === 255) ||
        (mime === "image/webp" &&
          head.startsWith("RIFF") &&
          head.slice(8, 15) === "WEBPVP8")),
    "Use a compressed JPEG or WebP.",
  );
  const key = crypto.randomUUID();
  const r = await db
    .prepare(
      `INSERT INTO request_images(id,buyer,role,created,mime,data,bytes)
 SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM request_images WHERE buyer=? AND created>?)<40
 AND (SELECT COALESCE(SUM(bytes),0) FROM request_images)+?<=500000000`,
    )
    .bind(
      key,
      buyer,
      role,
      Date.now(),
      mime,
      bytes,
      b.length,
      buyer,
      Date.now() - 86400000,
      b.length,
    )
    .run();
  if (!r.meta.changes)
    throw new Problem(
      "Upload limit reached. Contact the shop or try tomorrow.",
      429,
    );
  return { url: key };
}
export async function requests(env, buyer, action, seller = false) {
  const db = env.DB;
  if (!seller && !buyer) throw new Problem("Sign in first.", 401);
  if (action) {
    const creating = !seller && action.type === "create";
    let write,
      photos = [],
      id = creating ? crypto.randomUUID() : action.id;
    const now = Date.now();
    if (creating) {
      const d = details(action);
      photos = d.photos;
      write = db
        .prepare(
          "INSERT INTO requests(id,buyer,created,updated,stage,details) SELECT ?,?,?,?,'new',? WHERE (SELECT COUNT(*) FROM requests WHERE buyer=? AND created>?)<8",
        )
        .bind(id, buyer, now, now, JSON.stringify(d), buyer, now - 86400000);
    } else {
      const row = await db
        .prepare(query + " WHERE r.id=?")
        .bind(id)
        .first();
      if (!row || (!seller && row.buyer !== buyer))
        throw new Problem("Request not found.", 404);
      buyer = row.buyer;
      const next = advance(decode(row), action, seller);
      if (next.stage === "offered") photos = next.offer.photos;
      write = db
        .prepare(
          `UPDATE requests SET updated=?,stage=?,offer=? WHERE id=? AND stage=? AND NOT EXISTS(SELECT 1 FROM orders WHERE request_id=? AND ${active})`,
        )
        .bind(
          now,
          next.stage,
          next.offer ? JSON.stringify(next.offer) : null,
          id,
          row.stage,
          id,
        );
    }
    for (const file of photos) {
      const img = await db
        .prepare(
          "SELECT id FROM request_images WHERE id=? AND buyer=? AND role=? AND request_id IS NULL",
        )
        .bind(file, buyer, seller ? "seller" : "buyer")
        .first();
      requireThat(img, "Re-upload the request photos.");
    }
    const [result] = await db.batch([
      write,
      ...photos.map((file) =>
        db
          .prepare(
            "UPDATE request_images SET request_id=? WHERE id=? AND EXISTS(SELECT 1 FROM requests WHERE id=? AND updated=?)",
          )
          .bind(id, file, id, now),
      ),
    ]);
    if (!result.meta.changes)
      throw new Problem(
        "Refresh and try again. Up to eight new requests per day.",
        409,
      );
  }
  const list = seller
    ? db.prepare(query + " ORDER BY r.updated DESC LIMIT 150")
    : db
        .prepare(query + " WHERE r.buyer=? ORDER BY r.updated DESC LIMIT 80")
        .bind(buyer);
  return (await list.all()).results.map(decode);
}
export async function sellerImage(req, env, id) {
  const table = req.method === "GET" ? "request_images" : "requests";
  const row = await env.DB.prepare("SELECT buyer FROM " + table + " WHERE id=?")
    .bind(id)
    .first();
  if (!row) throw new Problem("Not found.", 404);
  return privateImage(req, env, row.buyer, "seller", id);
}
export async function account(env, buyer, action) {
  if (!buyer) throw new Problem("Sign in to continue.", 401);
  const c = await env.DB.prepare(
    "SELECT email,name,addresses,wishlist FROM customers WHERE id=?",
  )
    .bind(buyer)
    .first();
  if (!c) throw new Problem("Sign in again.", 401);
  let addresses = JSON.parse(c.addresses),
    wishlist = JSON.parse(c.wishlist);
  if (action?.type === "profile") {
    requireThat(
      typeof action.name === "string" &&
        action.name.trim() &&
        action.name.length <= 80 &&
        Array.isArray(action.addresses) &&
        action.addresses.length <= 3,
      "Check your name and addresses.",
    );
    c.name = action.name.trim();
    addresses = action.addresses.map(delivery);
    await env.DB.prepare("UPDATE customers SET name=?,addresses=? WHERE id=?")
      .bind(c.name, JSON.stringify(addresses), buyer)
      .run();
  } else if (action?.type === "wish" || action?.type === "mergeWishes") {
    wishlist =
      action.type === "wish"
        ? toggle(wishlist, action.id)
        : mergeWishes(wishlist, action.ids);
    await env.DB.prepare("UPDATE customers SET wishlist=? WHERE id=?")
      .bind(JSON.stringify(wishlist), buyer)
      .run();
  } else if (action) await requests(env, buyer, action);
  const history = (
    await env.DB.prepare(
      `SELECT ref,created,${orderStage} AS state,total,lines,tracking,mode FROM orders WHERE buyer=? AND (state IN ('pending','paid','shipped') OR (mode='upi' AND state='cancelled')) ORDER BY created DESC LIMIT 100`,
    )
      .bind(buyer)
      .all()
  ).results;
  return {
    ...c,
    addresses,
    wishlist,
    requests: await requests(env, buyer),
    orders: history.map((o) => ({ ...o, lines: JSON.parse(o.lines) })),
  };
}
export async function cleanup(env) {
  const now = Date.now(),
    day = 86400000;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(now),
    env.DB.prepare(
      "DELETE FROM request_images WHERE created<? AND request_id IS NULL",
    ).bind(now - day),
    env.DB.prepare(
      "DELETE FROM requests WHERE (stage IN ('closed','declined') AND updated<?) OR id IN (SELECT request_id FROM orders WHERE state='shipped' AND shipped<?)",
    ).bind(now - 30 * day, now - 60 * day),
    env.DB.prepare(
      "DELETE FROM request_images WHERE request_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM requests WHERE requests.id=request_images.request_id)",
    ),
  ]);
}
