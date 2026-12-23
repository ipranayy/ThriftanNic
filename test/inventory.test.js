import test from "node:test";
import assert from "node:assert/strict";
import {
  change,
  empty,
  percent,
  saleAnnouncement,
  price,
  retailComparison,
  quote,
  status,
  publicView,
} from "../src/store.js";
const now = 1700000000000;
test("sale ribbon omits product names and only announces real deadlines", () => {
  const p = {
    name: "Vintage Bomber",
    state: "live",
    discount: 50,
    banner: true,
  };
  assert.equal(saleAnnouncement(p, now), "50% OFF · SELECTED PIECES");
  const timed = { ...p, discount: 25, ends: now + 60000 };
  assert.match(
    saleAnnouncement(timed, now),
    /^25% OFF · LIMITED TIME · ENDS .* IST$/,
  );
  assert.equal(saleAnnouncement(timed, timed.ends), "");
  assert.equal(saleAnnouncement({ ...p, banner: false }, now), "");
  assert.equal(saleAnnouncement({ ...p, until: now + 1 }, now), "");
});
const add = (db = empty(), publish = true, included = true) =>
  change(
    db,
    {
      type: "save",
      publish,
      value: {
        name: "Bomber",
        price: 59900,
        size: "M–L",
        category: "Jackets",
        included,
        condition: "Good",
        photos: ["/media/00000000-0000-0000-0000-000000000000"],
      },
    },
    now,
  );
const promote = (db, value, ids = [1]) =>
  change(db, { type: "promote", ids, value }, now);
test("discount changes use original paise and also update the quote", () => {
  const first = promote(add(), { discount: 50, featured: true, banner: true });
  const next = promote(first, { discount: 25 });
  assert.equal(price(first.items[0]), 29950);
  assert.equal(next.items[0].price, 59900);
  assert.equal(quote(next, [1]).total, 44925);
  assert.match(quote(next, [1]).message, /T001 • Bomber • M–L • ₹449.25/);
  assert.equal(next.items[0].featured, true);
  const cleared = promote(next, { discount: 0 });
  assert.equal(price(cleared.items[0]), 59900);
  assert.equal(cleared.items[0].banner, false);
});
test("promotion stops at the exact deadline", () => {
  const db = promote(add(), { discount: 37, ends: now + 1, banner: true });
  assert.equal(percent(db.items[0], now), 37);
  assert.equal(quote(db, [1], now + 1).total, 59900);
  assert.equal(percent(db.items[0], now + 1), 0);
});
test("bulk highlights preserve individual discounts and reject invalid pieces", () => {
  const db = promote(add(add()), { discount: 25 });
  const batch = promote(db, { featured: true }, [1, 2]);
  assert.deepEqual(
    batch.items.map((x) => [x.featured, x.discount]),
    [
      [true, 0],
      [true, 25],
    ],
  );
  assert.throws(() => promote(db, { discount: 33 }, [1, 77]));
  assert.equal(db.items[1].discount, 25);
});
test("invalid discounts and past deadlines are rejected", () => {
  for (const discount of [-5, 100, 1.5, "12"])
    assert.throws(() => promote(add(), { discount }));
  assert.throws(() => promote(add(), { discount: 25, ends: now }));
});
test("draft metadata stays private until publication", () => {
  const db = add(add(empty(), false), false);
  assert.equal(publicView(db).items.length, 0);
  assert.throws(() => change(db, { type: "tease", id: 1 }));
  assert.throws(() => quote(db, [2]));
  const live = change(db, { type: "publish", ids: [2] });

  assert.equal(publicView(live).items.length, 1);
});
test("a 15-minute manual hold blocks quotes until released or expired", () => {
  const db = change(add(), { type: "hold", id: 1 }, now);
  assert.throws(() => quote(db, [1], now + 899999), { status: 409 });
  assert.equal(quote(db, [1], now + 900000).total, 59900);
  const early = change(db, { type: "release", id: 1 }, now + 1);
  assert.equal(status(early.items[0], now + 1), "live");
});
test("sold pieces lose all promotions and cannot be quoted or promoted", () => {
  const sold = change(
    promote(add(), { discount: 50, featured: true, banner: true }),
    { type: "sold", id: 1 },
  );
  assert.throws(() => quote(sold, [1]), { status: 409 });
  assert.throws(() => promote(sold, { featured: true }));
  const restored = change(sold, { type: "restore", id: 1 });
  assert.equal(quote(restored, [1]).total, 59900);
  assert.equal(restored.items[0].featured, false);
  assert.equal(restored.items[0].banner, false);
});
test("one-of-one bag rejects duplicate pieces and identifies extra shipping", () => {
  const db = add(add(), true, false);
  for (const ids of [[1, 1], [], [100]]) assert.throws(() => quote(db, ids));
  assert.match(quote(db, [1, 2]).message, /Subtotal ₹1,198 \+ shipping/);
});

const festive = (db, patch = {}) =>
  change(
    db,
    {
      type: "event",
      value: {
        active: true,
        title: "Festive sale",
        discount: 25,
        ids: [1],
        ends: now + 60000,
        ...patch,
      },
    },
    now,
  );

test("an event adds a second route to one inventory item, with identical prices across shop and quotes", () => {
  const db = festive(add(add()));
  const shop = publicView(db, now);
  assert.deepEqual(shop.event.ids, [1]);
  assert.equal(shop.items.length, 2);
  assert.equal(
    price(
      shop.items.find((p) => p.id === 1),
      now,
    ),
    44925,
  );
  assert.deepEqual(quote(shop, [1, 2], now).prices, [44925, 59900]);
  assert.equal(quote(shop, [1, 2], now).total, quote(db, [1, 2], now).total);
  assert.throws(() => quote(db, [1, 1], now));
  assert.equal(publicView(db, now + 60000).event, null);
  assert.equal(quote(shop, [1], now + 60000).total, 59900);
});
test("the better promotion wins and the item offer survives switching events", () => {
  const db = festive(promote(add(), { discount: 40 }));
  assert.equal(quote(db, [1], now).total, 35940);
  const bigger = festive(db, { discount: 50 });
  assert.equal(quote(bigger, [1], now).total, 29950);
  const off = festive(bigger, { active: false });
  assert.equal(quote(off, [1], now).total, 35940);
  assert.equal(publicView(off, now).event, null);
  assert.equal(quote(bigger, [1], now + 60000).total, 35940);
});
test("draft event items stay private and sold pieces leave the event", () => {
  const draft = festive(add(empty(), false));
  assert.equal(publicView(draft, now).event, null);
  const mixed = festive(add(draft), { ids: [1, 2] });
  assert.deepEqual(publicView(mixed, now).event.ids, [2]);
  const sold = change(mixed, { type: "sold", id: 2 }, now);
  assert.equal(publicView(sold, now).event, null);
  assert.deepEqual(sold.event.ids, [1]);
  assert.throws(() => quote(sold, [2], now));
  const re = change(sold, { type: "restore", id: 2 }, now);
  assert.equal(quote(re, [2], now).total, 59900);
});
test("event settings validate price, image, selection and deadline", () => {
  for (const patch of [
    { discount: 100 },
    { discount: -1 },
    { discount: 2.5 },
    { title: " " },
    { photo: "https://example.com/fake" },
    { ends: now },
    { ids: [] },
    { ids: [2] },
    { ids: [1, 1] },
  ])
    assert.throws(() => festive(add(), patch));
});
test("a seller can change department independently of category", () => {
  const db = add();
  assert.equal(db.items[0].department, "Unisex");
  const edit = (department) =>
    change(
      db,
      { type: "save", id: 1, value: { ...db.items[0], department } },
      now,
    );
  for (const d of ["Men", "Women", "Unisex"]) {
    assert.equal(edit(d).items[0].department, d);
    assert.equal(edit(d).items[0].category, "Jackets");
  }
  assert.throws(() => edit("Unknown"));
});
test("story publication requires consent, valid media and bounded fields", () => {
  const db = add(),
    value = {
      name: " A ",
      review: " Loved it ",
      photo: db.items[0].photos[0],
      consent: true,
    };
  const create = { type: "story", value, index: -1 };
  for (const bad of [
    { photo: "https://example.com" },
    { review: " " },
    { consent: false },
    { name: "x".repeat(51) },
  ])
    assert.throws(() => change(db, { ...create, value: { ...value, ...bad } }));
  const published = change(db, create);
  assert.deepEqual(publicView(published).stories, [
    { name: "A", review: "Loved it", photo: value.photo },
  ]);
  const updated = change(published, {
    ...create,
    index: 0,
    value: { ...value, name: "B" },
  });
  assert.equal(updated.stories[0].name, "B");
  assert.deepEqual(
    change(updated, { type: "story", index: 0, remove: true }).stories,
    [],
  );
  assert.equal(db.stories, undefined);
});
test("listing deadline ends public sale and blocks stale checkout at the exact second", () => {
  const initial = add(),
    save = {
      type: "save",
      id: 1,
      value: { ...initial.items[0], listUntil: now + 1000 },
    };
  assert.throws(() => change(initial, save, now + 1000));
  const db = change(initial, save, now);
  db.event = { active: true, ids: [1], discount: 50, title: "Special" };
  assert.equal(quote(db, [1], now + 999).total, 29950);
  assert.equal(status(db.items[0], now + 1000), "draft");
  assert.equal(publicView(db, now + 1000).items.length, 0);
  assert.equal(publicView(db, now + 1000).event, null);
  assert.throws(() => quote(db, [1], now + 1000), { status: 409 });
  const restored = change(db, { type: "publish", ids: [1] }, now + 2000);
  assert.equal(status(restored.items[0], now + 2000), "live");
  db.items[0].checkout = "pending";
  assert.equal(status(db.items[0], now + 2000), "reserved");
  delete db.items[0].checkout;
  assert.equal(
    change(db, { type: "sold", id: 1 }, now + 2000).items[0].state,
    "sold",
  );
});

test("₹800 stays ₹800 when a ₹1200 retail comparison is displayed or expires", () => {
  const db = add();
  db.items[0].price = 80000;
  const before = quote(db, [1], now);
  const compared = promote(db, {
    showRetail: true,
    retailPrices: { 1: 120000 },
    retailEnds: now + 60000,
  });
  const shop = publicView(compared, now);
  assert.deepEqual(quote(shop, [1], now), before);
  assert.deepEqual(quote(compared, [1], now), before);
  assert.equal(percent(shop.items[0], now), 0);
  assert.deepEqual(retailComparison(shop.items[0], now), {
    retail: 120000,
    difference: 40000,
  });
  assert.equal(retailComparison(shop.items[0], now + 60000), null);
  assert.equal(publicView(compared, now + 60000).items[0].retail, undefined);
  assert.equal(quote(compared, [1], now + 60000).total, 80000);
});
test("bulk retail comparisons preserve each item discount and respect event expiry", () => {
  const batch = promote(add(add()), { discount: 20 }, [1]);
  const before = quote(batch, [1, 2], now);
  const shown = promote(
    batch,
    { showRetail: true, retailPrices: { 1: 120000, 2: 110000 } },
    [1, 2],
  );
  assert.deepEqual(quote(shown, [1, 2], now), before);
  const hidden = promote(shown, { showRetail: false }, [1, 2]);
  const special = festive(hidden, {
    ids: [1, 2],
    discount: 0,
    showRetail: true,
  });
  const shop = publicView(special, now);
  assert.deepEqual(quote(shop, [1, 2], now), before);
  assert.equal(retailComparison(shop.items[0], now).difference, 50100);
  assert.equal(retailComparison(shop.items[1], now).difference, 72080);
  assert.equal(retailComparison(shop.items[0], now + 60000), null);
  assert.equal(publicView(hidden, now).items[1].retail, undefined);
  const reduced = festive(hidden, {
    ids: [1, 2],
    discount: 30,
    showRetail: true,
  });
  assert.deepEqual(
    quote(reduced, [1, 2], now),
    quote(festive(batch, { ids: [1, 2], discount: 30 }), [1, 2], now),
  );
});
test("comparison validation, missing references, sales and relisting", () => {
  for (const v of [0, 1, -100, 200.99, 100000000, null, "90000"]) {
    assert.throws(() =>
      promote(add(), { showRetail: true, retailPrices: { 1: v } }),
    );
  }
  assert.throws(() =>
    promote(
      add(add()),
      { showRetail: true, retailPrices: { 1: 90000 } },
      [1, 2],
    ),
  );
  assert.throws(() =>
    promote(add(), {
      showRetail: true,
      retailPrices: { 1: 90000 },
      retailEnds: now,
    }),
  );
  assert.throws(() => festive(add(), { showRetail: true }));
  const low = promote(add(), { showRetail: true, retailPrices: { 1: 50000 } });
  assert.equal(retailComparison(low.items[0], now), null);
  const high = promote(low, { showRetail: true, retailPrices: { 1: 90000 } });
  const sold = change(high, { type: "sold", id: 1 }, now);
  assert.equal(retailComparison(sold.items[0], now), null);
  assert.equal(
    retailComparison(change(sold, { type: "restore", id: 1 }).items[0], now),
    null,
  );
});
