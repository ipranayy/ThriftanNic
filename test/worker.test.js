import { confirmations } from "../server/mail.js";
import { createHmac } from "node:crypto";
import { orders, prune, receipt, start } from "../server/payments.js";
import { summary, example } from "../src/checkout.js";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import worker, { commit, load } from "../server/worker.js";
const origin = "https://shop.example";
const action = {
  type: "save",
  publish: true,
  value: {
    name: "Vintage Bomber",
    category: "Jackets",
    condition: "Good",
    photos: ["/media/00000000-0000-0000-0000-000000000000"],
    price: 59900,
    size: "M",
  },
};
function environment(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    readFileSync(
      new URL("../migrations/0001_inventory.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("../migrations/0002_orders.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("../migrations/0003_customers.sql", import.meta.url),
      "utf8",
    ),
  );
  return {
    DB: {
      batch(queries) {
        db.exec("BEGIN");
        try {
          const result = queries.map((q) => q.run());
          db.exec("COMMIT");
          return result;
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      },
      prepare(sql) {
        const q = db.prepare(sql);
        const bind = (...params) => ({
          first: () => q.get(...params),
          run: () => ({ meta: q.run(...params) }),
          all: () => ({ results: q.all(...params) }),
        });
        return { ...bind(), bind };
      },
    },
  };
}
const post = (path, body, from = origin) =>
  new Request(origin + path, {
    method: "POST",
    headers: { Origin: from, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
test("a missing seller session fails closed for admin HTML, API reads and writes", async () => {
  for (const path of [
    "/admin",
    "/admin/",
    "/admin/api/inventory",
    "/admin/api/upload",
    "/admin/api/orders",
    "/admin/api/requests",
    "/admin/api/reference/sample",
  ]) {
    for (const req of [
      new Request(origin + path),
      post(path, { action, version: 0 }),
    ]) {
      assert.equal((await worker.fetch(req, {})).status, 403);
    }
  }
});
test("stale edits cannot overwrite a newer price or simultaneous first write", async (t) => {
  const env = environment(t);
  const results = await Promise.allSettled([
    commit(env, action, 0),
    commit(env, action, 0),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.find((r) => r.status === "rejected").reason.status, 409);
  await commit(env, { type: "promote", ids: [1], value: { discount: 50 } }, 1);
  await assert.rejects(commit(env, action, 1), { status: 409 });
  const result = await load(env.DB);
  assert.equal(result.version, 2);
  assert.equal(result.db.items.length, 1);
  assert.equal(result.db.items[0].discount, 50);
});
test("public inventory omits drafts and server ignores client price", async (t) => {
  const env = environment(t);
  await commit(env, action, 0);
  await commit(env, { ...action, publish: false }, 1);
  const snap = await worker.fetch(new Request(origin + "/api/shop"), env);
  assert.equal(snap.headers.get("cache-control"), "no-store");
  assert.equal((await snap.json()).db.items.length, 1);
  const req = () => post("/api/quote", { ids: [1], total: 1 });
  assert.equal((await (await worker.fetch(req(), env)).json()).total, 59900);
  await commit(env, { type: "sold", id: 1 }, 2);
  assert.equal((await worker.fetch(req(), env)).status, 409);
  assert.equal(
    (
      await worker.fetch(
        post("/api/quote", { ids: [1] }, "https://elsewhere.example"),
        env,
      )
    ).status,
    403,
  );
});
test("photo cleanup skips every referenced photo including drafts", async (t) => {
  const env = environment(t);
  await commit(env, { ...action, publish: false }, 0);
  const art = "12345678-1234-1234-1234-123456789012";
  await commit(
    env,
    {
      type: "event",
      value: {
        title: "Winter",
        ids: [1],
        active: false,
        photo: "/media/" + art,
      },
    },
    1,
  );
  for (const key of ["old", art, action.value.photos[0].slice(7)])
    env.DB.prepare("INSERT INTO media VALUES(?,0,123)").bind(key).run();
  const deleted = [];
  env.PHOTOS = { delete: async (k) => deleted.push(k) };
  let done;
  worker.scheduled({}, env, { waitUntil: (p) => (done = p) });
  await done;
  assert.deepEqual(deleted, ["old"]);
});

async function fixture(t) {
  const env = {
    ...environment(t),
    SHOP_ORIGIN: origin,
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_fixture",
    RAZORPAY_KEY_SECRET: "test-only",
    RAZORPAY_WEBHOOK_SECRET: "test-hook-only",
  };
  await commit(env, action, 0);
  await commit(env, { type: "promote", ids: [1], value: { discount: 50 } }, 1);
  await commit(env, { type: "settings", value: { fee: 7900 } }, 2);
  const links = new Map();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const id = url.split("/").at(-1);
    if (id === "payment_links") {
      const request = JSON.parse(options.body);
      assert.equal(request.amount, 37850);
      assert.equal(request.customer, undefined);
      assert.deepEqual(request.notify, { sms: false, email: false });
      const link = {
        ...request,
        id: "plink_" + links.size,
        amount_paid: 0,
        status: "created",
        short_url: "https://rzp.io/i/test",
      };
      links.set(link.id, link);
      return Response.json(link);
    }
    if (id === "cancel") {
      links.get(url.split("/").at(-2)).status = "cancelled";
      return Response.json({});
    }
    return Response.json(links.get(id));
  });
  const input = {
    ids: [1],
    ...summary((await load(env.DB)).db, [1]),
    delivery: example,
  };
  return { env, input, links };
}
test("payment setup fails closed and validates address, shipping and discounts before creating links", async (t) => {
  const { env, input, links } = await fixture(t);
  await assert.rejects(
    start({ ...env, RAZORPAY_MODE: "live" }, input, origin),
    { status: 503 },
  );
  for (const patch of [
    { delivery: { ...example, pin: "123" } },
    { delivery: { ...example, phone: "1234567890" } },
    { total: 1 },
    { shipping: 0 },
    { ids: [1, 1] },
  ])
    await assert.rejects(start(env, { ...input, ...patch }, origin));
  await commit(env, { type: "settings", value: { fee: null } }, 3);
  await assert.rejects(start(env, input, origin), /delivery charges/);
  assert.equal(links.size, 0);
});
test("concurrent checkouts return only one usable payment link, no address or order ref leaks", async (t) => {
  const { env, input, links } = await fixture(t);
  const results = await Promise.allSettled([
    start(env, input, origin),
    start(env, input, origin),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    [...links.values()].filter((x) => x.status === "created").length,
    1,
  );
  const { ref } = results.find((x) => x.status === "fulfilled").value;
  const publicResult = await (
    await worker.fetch(new Request(origin + "/api/shop"), env)
  ).text();
  assert.equal(publicResult.includes(ref), false);
  assert.equal(publicResult.includes(example.phone), false);
  assert.equal(JSON.parse(publicResult).db.items[0].checkout, true);
  assert.equal((await orders(env)).orders[0].delivery, null);
  await assert.rejects(start(env, input, origin), { status: 409 });
  await assert.rejects(commit(env, { type: "release", id: 1 }, 4), {
    status: 409,
  });
  await assert.rejects(commit(env, { type: "sold", id: 1 }, 4), {
    status: 409,
  });
  await assert.rejects(orders(env, { type: "ship", ref }), { status: 409 });
});
test("receipt ignores client claims, confirms exact payment, provides delivery to seller only", async (t) => {
  const { env, input, links } = await fixture(t);
  const r = await worker.fetch(post("/api/checkout", input), env);
  assert.equal(r.status, 200);
  const { ref } = await r.json(),
    link = links.get("plink_0");
  const fake = await worker.fetch(
    post("/api/receipt", { ref, status: "paid" }),
    env,
  );
  assert.equal((await fake.json()).state, "pending");
  link.status = "paid";
  link.amount_paid = 1;
  assert.equal((await receipt(env, ref)).state, "pending");
  link.amount_paid = link.amount;
  link.currency = "USD";
  await assert.rejects(receipt(env, ref), { status: 502 });
  link.currency = "INR";
  const confirmation = await receipt(env, ref);
  assert.equal(confirmation.state, "paid");
  assert.equal(confirmation.delivery, undefined);
  assert.equal((await load(env.DB)).db.items[0].state, "sold");
  assert.deepEqual((await orders(env)).orders[0].delivery, example);
  assert.equal(
    (await orders(env, { type: "ship", ref })).orders[0].state,
    "shipped",
  );
  env.DB.prepare("UPDATE orders SET shipped=0").run();
  await prune(env);
  assert.equal((await orders(env)).orders[0].delivery, null);
});
test("webhooks require valid signature and verified provider state, repeated delivery idempotent", async (t) => {
  const { env, input, links } = await fixture(t);
  const { ref } = await start(env, input, origin),
    link = links.get("plink_0");
  async function send(valid) {
    const body = JSON.stringify({
      event: "payment_link.paid",
      payload: { payment_link: { entity: { ...link, status: "paid" } } },
    });
    const signature = createHmac(
      "sha256",
      valid ? env.RAZORPAY_WEBHOOK_SECRET : "wrong",
    )
      .update(body)
      .digest("hex");
    return worker.fetch(
      new Request(origin + "/api/razorpay/webhook", {
        method: "POST",
        body,
        headers: { "X-Razorpay-Signature": signature },
      }),
      env,
    );
  }
  assert.equal((await send(false)).status, 400);
  assert.equal((await send(true)).status, 200);
  assert.equal((await receipt(env, ref)).state, "pending");
  link.status = "paid";
  link.amount_paid = link.amount;
  assert.equal((await send(true)).status, 200);
  assert.equal((await send(true)).status, 200);
  assert.equal((await load(env.DB)).version, 5);
  assert.equal((await orders(env)).orders[0].state, "paid");
});
test("cron releases inventory after confirmed expiry and scrubs the abandoned address", async (t) => {
  const { env, input, links } = await fixture(t);
  const { ref } = await start(env, input, origin);
  env.DB.prepare("UPDATE orders SET created=0").run();
  links.get("plink_0").status = "expired";
  let done;
  worker.scheduled({ cron: "*/5 * * * *" }, env, {
    waitUntil: (p) => (done = p),
  });
  await done;
  assert.equal(
    env.DB.prepare("SELECT delivery FROM orders").first().delivery,
    null,
  );
  assert.equal((await receipt(env, ref)).state, "expired");
  assert.equal((await load(env.DB)).db.items[0].checkout, undefined);
  assert.equal((await start(env, input, origin)).url, "https://rzp.io/i/test");
});

import {
  account,
  requests,
  buyerRequest,
  privateImage,
  cleanup,
} from "../server/customers.js";
import { offerCatalog } from "../src/requests.js";
const requestData = {
  type: "create",
  description: "A black bomber jacket",
  size: "M",
  contact: "buyer@example.com",
  budget: "500–1000",
};
const proposal = {
  stage: "offered",
  name: "Cropped bomber",
  note: "Lightly worn cuffs",
  size: "M",
  price: 37850,
};
function register(env, id = "a") {
  env.DB.prepare("INSERT INTO customers(id,email,name) VALUES(?,?,?)")
    .bind(id, id + "@example.com", "Customer")
    .run();
}
async function uploadTest(env, role = "buyer") {
  const data = Uint8Array.of(255, 216, 255, 224, 1, 2, 3);
  const req = new Request(origin + "/api/reference/upload", {
    method: "POST",
    body: data,
    headers: { "Content-Type": "image/jpeg" },
  });
  return (await privateImage(req, env, "a", role)).url;
}
test("account and private requests are scoped to authenticated buyers", async (t) => {
  const env = environment(t);
  register(env);
  register(env, "b");
  for (const path of [
    "/api/account",
    "/api/reference/upload",
    "/admin/api/requests",
  ]) {
    const r = await worker.fetch(post(path, requestData), env);
    assert.ok([401, 403].includes(r.status));
  }
  const file = await uploadTest(env);
  const a = { ...requestData, photos: [file] };
  await assert.rejects(account(env, "b", a));
  const first = await account(env, "a", a);
  const id = first.requests[0].id;
  assert.equal((await account(env, "b")).requests.length, 0);
  await assert.rejects(buyerRequest(env, "b", id), { status: 404 });
  await assert.rejects(account(env, "b", { id, stage: "closed" }), {
    status: 404,
  });
  await assert.rejects(account(env, "a", { id, stage: "offered" }), {
    status: 409,
  });
  await assert.rejects(
    privateImage(new Request(origin), env, "b", "buyer", file),
    { status: 404 },
  );
  const img = await privateImage(new Request(origin), env, "a", "buyer", file);
  assert.equal(img.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await img.arrayBuffer()).byteLength, 7);
  assert.equal(
    (await account(env, "a", { type: "wish", id: 4 })).wishlist[0],
    4,
  );
  assert.deepEqual((await account(env, "b")).wishlist, []);
  assert.deepEqual(
    (
      await account(env, "a", {
        type: "profile",
        name: "Ada",
        addresses: [example],
      })
    ).addresses,
    [example],
  );
  await account(env, "a", { id, stage: "closed" });
  env.DB.prepare("UPDATE requests SET updated=0").run();
  await cleanup(env);
  await assert.rejects(
    privateImage(new Request(origin), env, "a", "buyer", file),
    { status: 404 },
  );
});
test("a private quote can only be paid once, after acceptance, and tracks shipping independently", async (t) => {
  const { env, links } = await fixture(t);
  register(env);
  register(env, "b");
  const r = (
    await account(env, "a", { ...requestData, photos: [await uploadTest(env)] })
  ).requests[0];
  const id = r.id;
  await requests(env, null, { id, stage: "sourcing" }, true);
  const offered = (
    await requests(
      env,
      null,
      { ...proposal, id, photos: [await uploadTest(env, "seller")] },
      true,
    )
  )[0];
  assert.throws(() => offerCatalog(offered));
  const accepted = (await account(env, "a", { id, stage: "accepted" }))
    .requests[0];
  const input = {
    ids: [id],
    requestId: id,
    ...summary(offerCatalog(accepted), [id]),
    delivery: example,
  };
  await assert.rejects(start(env, input, origin, "b"));
  await assert.rejects(start(env, { ...input, total: 1 }, origin, "a"));
  const { ref } = await start(env, input, origin, "a");
  await assert.rejects(start(env, input, origin, "a"));
  await assert.rejects(requests(env, null, { id, stage: "closed" }, true));
  const link = links.get("plink_0");
  link.status = "paid";
  link.amount_paid = link.amount;
  assert.equal((await receipt(env, ref)).state, "paid");
  assert.equal((await load(env.DB)).db.items[0].state, "live");
  await orders(env, { type: "ship", ref, tracking: "Sample courier 123" });
  const acc = await account(env, "a");
  assert.equal(acc.requests[0].stage, "shipped");
  assert.equal(acc.orders[0].tracking, "Sample courier 123");
  assert.equal((await account(env, "b")).orders.length, 0);
});
test("Google callback requires original browser state and session logout revokes access", async (t) => {
  const env = {
    ...environment(t),
    SHOP_ORIGIN: origin,
    GOOGLE_CLIENT_ID: "example",
    GOOGLE_CLIENT_SECRET: "sample",
  };
  register(env);
  const init = await worker.fetch(
    new Request(origin + "/api/auth/google?next=request"),
    env,
  );
  assert.equal(init.status, 303);
  assert.match(init.headers.get("Set-Cookie"), /HttpOnly; Secure; Path=\//);
  const fail = await worker.fetch(
    new Request(origin + "/api/auth/callback?code=unmatched&state=bad"),
    env,
  );
  assert.equal(fail.headers.get("Location"), "/#login-error");
  const token = "a".repeat(32);
  env.DB.prepare("INSERT INTO sessions(token,buyer,expires) VALUES(?,?,?)")
    .bind(token, "a", Date.now() + 50000)
    .run();
  const cookies = { Cookie: "__Host-buyer=" + token, Origin: origin };
  const get = async () =>
    (
      await worker.fetch(
        new Request(origin + "/api/account", { headers: cookies }),
        env,
      )
    ).json();
  assert.equal((await get()).name, "Customer");
  await worker.fetch(
    new Request(origin + "/api/auth/logout", {
      method: "POST",
      headers: cookies,
    }),
    env,
  );
  assert.equal(await get(), null);
});

test("receipt emails skip test and pending orders, then retry once with the same key", async (t) => {
  const env = {
    ...environment(t),
    SHOP_ORIGIN: origin,
    RAZORPAY_MODE: "test",
    RESEND_API_KEY: "dummy",
    ORDER_FROM: "shop@example.com",
  };
  for (const [ref, state, mode] of [
    ["pending-order", "pending", "live"],
    ["test-order", "paid", "test"],
    ["live-order", "paid", "live"],
  ]) {
    env.DB.prepare(
      "INSERT INTO orders(ref,created,expires,state,mode,link,total,shipping,lines,delivery,stamp,email) VALUES(?,?,0,?,?,?,74900,0,'[]','{\"address\":\"private\"}','sample','buyer@example.com')",
    )
      .bind(ref, Date.now(), state, mode, ref)
      .run();
  }
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    sent.push({ url, ...options });
    return new Response("", { status: sent.length === 1 ? 503 : 200 });
  });
  await confirmations(env);
  assert.equal(sent.length, 0);
  env.RAZORPAY_MODE = "live";
  await confirmations(env);
  await confirmations(env);
  await confirmations(env);
  assert.equal(sent.length, 2);
  for (const msg of sent) {
    assert.equal(msg.url, "https://api.resend.com/emails");
    assert.equal(msg.headers["Idempotency-Key"], "paid-live-order");
    assert.deepEqual(JSON.parse(msg.body).to, ["buyer@example.com"]);
    assert.match(msg.body, /749/);
    assert.doesNotMatch(msg.body, /private/);
  }
});

test("event prices are validated on the server and stale checkout amounts fail before payment", async (t) => {
  const { env, input, links } = await fixture(t);
  const event = { title: "Holiday", ids: [1], active: true, discount: 60 };
  await commit(env, { type: "event", value: event }, 3);
  const shop = (
    await (await worker.fetch(new Request(origin + "/api/shop"), env)).json()
  ).db;
  const current = { ...input, ...summary(shop, [1]) };
  assert.equal(current.total, 31860);
  assert.equal(
    (await (await worker.fetch(post("/api/quote", { ids: [1] }), env)).json())
      .total,
    23960,
  );
  await assert.rejects(start(env, input, origin), { status: 409 });
  await commit(env, { type: "event", value: { ...event, active: false } }, 4);
  await assert.rejects(start(env, current, origin), { status: 409 });
  assert.equal(links.size, 0);
});
test("importing guest favourites keeps prior saves without duplicates and isolates accounts", async (t) => {
  const env = environment(t);
  register(env);
  register(env, "b");
  await account(env, "a", { type: "wish", id: 5 });
  const merge = (ids) => account(env, "a", { type: "mergeWishes", ids });
  assert.deepEqual((await merge([3, 4, 3])).wishlist, [3, 4, 5]);
  assert.deepEqual((await merge([3, 4])).wishlist, [3, 4, 5]);
  await assert.rejects(merge([-1]));
  assert.deepEqual((await account(env, "b")).wishlist, []);
});

import { reviewCount, reconcile, submitUPI } from "../server/payments.js";
const payeeSettings = {
  upiEnabled: true,
  upiName: "Sample Owner",
  upiPrimary: "sample@bank",
  upiBackup: "backup@other",
  fee: 7900,
};
async function upiShop(t) {
  const env = { ...environment(t), SHOP_ORIGIN: origin };
  await commit(env, action, 0);
  await commit(env, action, 1);
  await commit(env, { type: "settings", value: payeeSettings }, 2);
  const { db } = await load(env.DB);
  const bag = (ids = [1]) => ({
    method: "upi",
    ids,
    ...summary(db, ids),
    delivery: example,
  });
  return { env, bag };
}
const claim = (ref, utr = "612312345678") => ({ ref, utr, channel: "primary" });
test("UPI only on configured origin, payees stay out of catalogue, totals checked, claims cannot approve", async (t) => {
  const { env, bag } = await upiShop(t);
  const pub = await (
    await worker.fetch(new Request(origin + "/api/shop"), env)
  ).json();
  assert.equal(pub.db.upi, true);
  assert.doesNotMatch(JSON.stringify(pub), /sample@bank|backup@other/);
  await assert.rejects(start(env, bag(), "https://other.example"), {
    status: 503,
  });
  await assert.rejects(start(env, { ...bag(), total: 1 }, origin), {
    status: 409,
  });
  await assert.rejects(start(env, { ...bag(), method: "razorpay" }, origin), {
    status: 503,
  });
  const checkout = await (
    await worker.fetch(post("/api/checkout", bag([1, 2])), env)
  ).json();
  const { ref } = checkout;
  assert.equal(checkout.total, 127700);
  assert.equal(checkout.payee.primary, "sample@bank");
  assert.ok(
    checkout.expires - checkout.now <= 900000 &&
      checkout.expires - checkout.now > 895000,
  );
  assert.equal(
    (
      await worker.fetch(
        post("/admin/api/orders", { type: "approve", ...claim(ref) }),
        env,
      )
    ).status,
    403,
  );
  assert.equal(
    (await worker.fetch(new Request(origin + "/admin/api/reviews"), env))
      .status,
    403,
  );
  await assert.rejects(orders(env, { type: "approve", ...claim(ref) }), {
    status: 409,
  });
  await assert.rejects(submitUPI(env, claim(ref, "12345"), origin), {
    status: 400,
  });
  await assert.rejects(
    submitUPI(env, { ...claim(ref), channel: "other" }, origin),
    { status: 400 },
  );
  const result = await (
    await worker.fetch(
      post("/api/upi", {
        ...claim(ref),
        type: "approve",
        state: "paid",
        total: 1,
      }),
      env,
    )
  ).json();
  assert.equal(result.state, "review");
  assert.equal(result.total, 127700);
  assert.equal((await submitUPI(env, claim(ref), origin)).state, "review");
  assert.doesNotMatch(
    JSON.stringify(result),
    /Sample|612312345678|delivery|payee/,
  );
  assert.equal((await reviewCount(env)).count, 1);
  assert.equal((await orders(env)).sales.count, 0);
  await assert.rejects(orders(env, { type: "ship", ref }), { status: 409 });
  await assert.rejects(commit(env, { type: "sold", id: 1 }, 4));
  env.DB.prepare("UPDATE orders SET expires=0").run();
  await reconcile(env);
  assert.equal((await receipt(env, ref)).state, "review");
  await assert.rejects(start(env, bag(), origin), { status: 409 });
  const latest = await orders(env, { type: "approve", ...claim(ref) });
  assert.equal(latest.sales.gross, 127700);
  assert.equal(latest.orders[0].state, "paid");
  assert.deepEqual(
    (await load(env.DB)).db.items.map((i) => i.state),
    ["sold", "sold"],
  );
  assert.equal((await reviewCount(env)).count, 0);
  await assert.rejects(orders(env, { type: "reject", ...claim(ref) }), {
    status: 409,
  });
  assert.equal(
    (await orders(env, { type: "ship", ref, tracking: "Parcel" })).orders[0]
      .state,
    "shipped",
  );
});
test("only one concurrent order per piece, unpaid holds expire without Razorpay and discard addresses", async (t) => {
  const { env, bag } = await upiShop(t);
  const results = await Promise.allSettled([
    start(env, bag(), origin),
    start(env, bag(), origin),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const { ref } = results.find((r) => r.value).value;
  env.DB.prepare("UPDATE orders SET expires=0").run();
  await assert.rejects(submitUPI(env, claim(ref), origin), { status: 409 });
  await reconcile(env);
  assert.equal((await receipt(env, ref)).state, "expired");
  const closed = (await orders(env)).orders[0];
  assert.equal(closed.state, "expired");
  assert.equal(closed.delivery, null);
  assert.equal(
    env.DB.prepare("SELECT delivery FROM orders").first().delivery,
    null,
  );
  assert.equal((await start(env, bag(), origin)).state, "pending");
});
test("same UTR cannot be used twice, including after shipment, rejection releases only the relevant item", async (t) => {
  const { env, bag } = await upiShop(t);
  const a = await start(env, bag(), origin),
    b = await start(env, bag([2]), origin);
  const result = await Promise.allSettled(
    [a, b].map(({ ref }) => submitUPI(env, claim(ref), origin)),
  );
  const i = result.findIndex((r) => r.status === "fulfilled");
  assert.equal(result[1 - i].reason.status, 409);
  const x = claim([a, b][i].ref),
    y = { ...claim([a, b][1 - i].ref, "612312345679"), channel: "backup" };
  await orders(env, { ...x, type: "approve" });
  await orders(env, { ...x, type: "ship" });
  await assert.rejects(submitUPI(env, claim(y.ref), origin), { status: 409 });
  await submitUPI(env, y, origin);
  const admin = await orders(env);
  assert.equal(admin.orders[0].delivery.upi.channel, "backup");
  assert.equal(admin.orders[0].utr, y.utr);
  await assert.rejects(orders(env, { ...y, type: "reject", utr: x.utr }), {
    status: 409,
  });
  await orders(env, { ...y, type: "reject" });
  assert.equal((await receipt(env, y.ref)).state, "cancelled");
  assert.equal((await start(env, bag([2 - i]), origin)).state, "pending");
  assert.equal((await receipt(env, x.ref)).state, "shipped");
});
test("UPI settings cannot redirect an existing checkout, signed-in history and optional email follow approval", async (t) => {
  const { env, bag } = await upiShop(t);
  register(env);
  env.RESEND_API_KEY = "dummy";
  env.ORDER_FROM = "shop@example.com";
  let sent = 0;
  t.mock.method(globalThis, "fetch", async () => {
    sent++;
    return new Response("");
  });
  const { ref } = await start(
    env,
    { ...bag(), email: "buyer@example.com" },
    origin,
    "a",
  );
  await commit(
    env,
    {
      type: "settings",
      value: {
        ...payeeSettings,
        upiPrimary: "different@bank",
        upiEnabled: false,
      },
    },
    4,
  );
  await assert.rejects(start(env, bag([2]), origin), { status: 409 });
  assert.equal(
    (await receipt(env, ref)).payee.primary,
    payeeSettings.upiPrimary,
  );
  await submitUPI(env, claim(ref), origin);
  assert.equal((await account(env, "a")).orders[0].state, "review");
  await confirmations(env);
  assert.equal(sent, 0);
  await orders(env, { type: "approve", ...claim(ref) });
  await confirmations(env);
  await confirmations(env);
  assert.equal(sent, 1);
  assert.equal((await account(env, "a")).orders[0].state, "paid");
});
test("custom UPI offers reserve independently and cannot sell twice", async (t) => {
  const { env } = await upiShop(t);
  register(env);
  const r = (
    await account(env, "a", { ...requestData, photos: [await uploadTest(env)] })
  ).requests[0];
  const id = r.id;
  await requests(
    env,
    null,
    { ...proposal, id, photos: [await uploadTest(env, "seller")] },
    true,
  );
  const accepted = (await account(env, "a", { id, stage: "accepted" }))
    .requests[0];
  const offer = {
    method: "upi",
    ids: [id],
    requestId: id,
    ...summary(offerCatalog(accepted), [id]),
    delivery: example,
  };
  const { ref } = await start(env, offer, origin, "a");
  await submitUPI(env, claim(ref), origin);
  assert.equal((await account(env, "a")).requests[0].stage, "review");
  await assert.rejects(start(env, offer, origin, "a"));
  await orders(env, { type: "approve", ...claim(ref) });
  assert.equal((await account(env, "a")).requests[0].stage, "paid");
  assert.equal((await load(env.DB)).db.items[0].state, "live");
});
test("retail display changes leave the buyer's UPI checkout amount and sale total unchanged", async (t) => {
  const { env, bag } = await upiShop(t);
  const input = bag();
  await commit(
    env,
    {
      type: "promote",
      ids: [1],
      value: { showRetail: true, retailPrices: { 1: 120000 } },
    },
    3,
  );
  const shop = (
    await (await worker.fetch(new Request(origin + "/api/shop"), env)).json()
  ).db;
  assert.deepEqual(summary(shop, [1]), summary((await load(env.DB)).db, [1]));
  const hold = await start(env, input, origin);
  assert.equal(hold.total, 59900 + 7900);
  assert.equal(
    (await submitUPI(env, claim(hold.ref), origin)).total,
    input.total,
  );
  assert.equal(
    (await orders(env, { type: "approve", ...claim(hold.ref) })).sales.gross,
    input.total,
  );
});
