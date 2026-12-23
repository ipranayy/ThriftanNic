import { auth, identity, ready } from "./identity.js";
import {
  requests,
  account,
  privateImage,
  sellerImage,
  cleanup,
} from "./customers.js";
import { confirmations } from "./mail.js";
import { load } from "./catalog.js";
export { load };
import {
  paymentMode,
  upiPayee,
  submitUPI,
  reviewCount,
  start,
  receipt,
  orders,
  webhook,
  reconcile,
  prune,
} from "./payments.js";
import { jwtVerify, createRemoteJWKSet } from "jose";
import {
  change,
  publicView,
  quote,
  Problem,
  validPhoto,
  requireThat,
} from "../src/store.js";

const json = (obj, status = 200) =>
  Response.json(obj, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const deny = () => {
  throw new Problem(
    "Seller access required. Open the protected seller URL and sign in.",
    403,
  );
};
let ring, team;
export async function authorize(request, env) {
  const jwt = request.headers.get("cf-access-jwt-assertion");
  if (
    !jwt ||
    !env.SELLER_EMAIL ||
    !env.ACCESS_AUD ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER)
  )
    deny();
  if (team !== env.ACCESS_ISSUER) {
    team = env.ACCESS_ISSUER;
    ring = createRemoteJWKSet(new URL(team + "/cdn-cgi/access/certs"));
  }
  try {
    const { payload } = await jwtVerify(jwt, ring, {
      algorithms: ["RS256"],
      issuer: team,
      audience: env.ACCESS_AUD,
      requiredClaims: ["exp", "iat", "email"],
    });
    if (payload.email.toLowerCase() !== env.SELLER_EMAIL.trim().toLowerCase())
      deny();
  } catch {
    deny();
  }
}
export async function commit(env, action, version) {
  const snap = await load(env.DB);
  const conflict = () => {
    throw new Problem(
      "Inventory changed on another device. Reload and try again.",
      409,
    );
  };
  if (snap.version !== version) conflict();
  const db = change(snap.db, action);
  const body = JSON.stringify(db);
  if (new TextEncoder().encode(body).length > 1400000)
    throw new Problem("Remove older sold items before adding more.", 413);
  // A single compare-and-swap also makes bulk promotions all-or-nothing.
  const write =
    version === 0
      ? env.DB.prepare(
          "INSERT OR IGNORE INTO catalog(id,version,body) VALUES(1,1,?)",
        ).bind(body)
      : env.DB.prepare(
          "UPDATE catalog SET body=?,version=version+1 WHERE id=1 AND version=?",
        ).bind(body, version);
  if ((await write.run()).meta.changes !== 1) conflict();
  return { db, version: version + 1 };
}
function photoType(data) {
  const b = new Uint8Array(data);
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  const header = new TextDecoder().decode(data.slice(0, 16));
  if (header.startsWith("RIFF") && header.slice(8, 15) === "WEBPVP8")
    return "image/webp";
  return null;
}
async function upload(req, env) {
  if (
    !["image/webp", "image/jpeg"].includes(req.headers.get("content-type")) ||
    Number(req.headers.get("content-length")) > 450000
  )
    throw new Problem("Upload a compressed WebP or JPEG photo.", 413);
  const data = await req.arrayBuffer();
  requireThat(
    data.byteLength <= 450000 &&
      photoType(data) === req.headers.get("content-type"),
    "Unsupported photo format.",
  );
  const key = crypto.randomUUID();
  const res = await env.DB.prepare(
    "INSERT INTO media(key,uploaded,bytes) SELECT ?,?,? WHERE (SELECT COALESCE(SUM(bytes),0) FROM media)+? <= 900000000",
  )
    .bind(key, Date.now(), data.byteLength, data.byteLength)
    .run();
  if (!res.meta.changes)
    throw new Problem("Photo space full. Remove old sold listings.", 413);
  await env.PHOTOS.put(key, data);
  return json({ url: "/media/" + key });
}
async function sweep(env) {
  const { db } = await load(env.DB);
  const used = new Set([
    db.settings.hero,
    ...(db.stories || []).map((story) => story.photo),
    db.event?.photo,
    ...db.items.flatMap((p) => p.photos),
  ]);
  const { results } = await env.DB.prepare(
    "SELECT key FROM media WHERE uploaded<?",
  )
    .bind(Date.now() - 7 * 86400000)
    .all();
  for (const { key } of results
    .filter((x) => !used.has("/media/" + x.key))
    .slice(0, 100)) {
    await env.PHOTOS.delete(key);
    await env.DB.prepare("DELETE FROM media WHERE key=?").bind(key).run();
  }
}
async function route(req, env, ctx) {
  const url = new URL(req.url),
    path = url.pathname;
  const post = req.method === "POST";
  if (!post && req.method !== "GET")
    return json({ error: "Method not allowed" }, 405);
  if (post && path === "/api/razorpay/webhook")
    return json(await webhook(req, env));
  if (post && req.headers.get("Origin") !== url.origin) deny();
  if (path.startsWith("/api/auth/")) return auth(env, req, url);
  if (path === "/api/account") {
    const buyer = await identity(env, req);
    if (!buyer && !post) return json(null);
    return json(await account(env, buyer, post ? await read(req) : null));
  }
  if (path.startsWith("/api/reference/")) {
    const v = await privateImage(
      req,
      env,
      await identity(env, req),
      "buyer",
      path.slice(15),
    );
    return post ? json(v) : v;
  }
  if (path === "/admin" || path.startsWith("/admin/")) {
    await authorize(req, env);
    if (path === "/admin/api/requests")
      return json(
        await requests(env, null, post ? await read(req) : null, true),
      );
    if (path.startsWith("/admin/api/reference/")) {
      const v = await sellerImage(req, env, path.split("/").pop());
      return post ? json(v) : v;
    }
    if (path === "/admin/api/reviews" && !post)
      return json(await reviewCount(env));
    if (path === "/admin/api/orders")
      return json(await orders(env, post ? await read(req) : null));
    if (path === "/admin/api/upload" && post) return upload(req, env);
    if (path === "/admin/api/inventory") {
      if (!post) return json(await load(env.DB));
      const body = await read(req);
      return json(await commit(env, body.action, body.version));
    }
    if (!post && ["/admin", "/admin/"].includes(path))
      return env.ASSETS.fetch(new Request(url.origin + "/"));
    return json({ error: "Missing route" }, 404);
  }
  if (path === "/api/shop" && !post) {
    const { db, version } = await load(env.DB);
    return json({
      db: {
        ...publicView(db),
        google: ready(env, url),
        emailEnabled: !!(env.RESEND_API_KEY && env.ORDER_FROM),
        paymentMode: url.origin === env.SHOP_ORIGIN ? paymentMode(env) : null,
        upi: !!upiPayee(db.settings, env, url.origin),
      },
      version,
      now: Date.now(),
    });
  }
  if (post && ["/api/checkout", "/api/receipt", "/api/upi"].includes(path)) {
    const client = req.headers.get("CF-Connecting-IP") || "local";
    if (
      env.CHECKOUT_LIMIT &&
      !(await env.CHECKOUT_LIMIT.limit({ key: path + ":" + client })).success
    )
      throw new Problem("Please wait one minute and try again.", 429);
    const input = await read(req);
    if (path === "/api/upi")
      return json(await submitUPI(env, input, url.origin));
    return json(
      path === "/api/checkout"
        ? await start(env, input, url.origin, await identity(env, req))
        : await receipt(env, input.ref),
    );
  }
  if (path === "/api/quote" && post) {
    const { ids } = await read(req);
    const { db } = await load(env.DB);
    return json(quote(db, ids));
  }
  if (validPhoto(path) && !post) {
    const cache = globalThis.caches?.default;
    const hit = await cache?.match(req);
    if (hit) return hit;
    const bytes = await env.PHOTOS.get(path.slice(7), "arrayBuffer");
    if (!bytes)
      return new Response(null, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    const res = new Response(bytes, {
      headers: {
        "Content-Type": photoType(bytes) || "application/octet-stream",
        "Cache-Control": "public,max-age=86400,immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
    if (cache) ctx.waitUntil(cache.put(req, res.clone()));
    return res;
  }
  return json({ error: "Not found" }, 404);
}
async function read(req) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length")) > 64000
  )
    throw new Problem("Invalid request.");
  try {
    const value = await req.json();
    if (!value || typeof value !== "object") throw Error();
    return value;
  } catch {
    throw new Problem("Invalid request.");
  }
}
export default {
  async fetch(req, env, ctx) {
    try {
      return await route(req, env, ctx);
    } catch (e) {
      return e instanceof Problem
        ? json({ error: e.message }, e.status)
        : json({ error: "Unable to load the store. Please try again." }, 503);
    }
  },
  scheduled(event, env, ctx) {
    if (event.cron === "*/5 * * * *")
      ctx.waitUntil(Promise.all([reconcile(env), confirmations(env)]));
    else ctx.waitUntil(Promise.all([sweep(env), prune(env), cleanup(env)]));
  },
};
