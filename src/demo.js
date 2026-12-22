import {
  advance,
  details,
  offerCatalog,
  mergeWishes,
  toggle,
} from "./requests";
import { example, validateOrder } from "./checkout";
import { get, set, update } from "idb-keyval";
import { change, publicView, quote, empty } from "./store";
const key = "thriftannic-preview-1";
function updateSample(db) {
  if (db.event !== undefined) return;
  const departments = [
    "Unisex",
    "Men",
    "Women",
    "Unisex",
    "Men",
    "Men",
    "Women",
    "Unisex",
    "Women",
    "Men",
    "Unisex",
  ];
  for (const p of db.items) p.department ??= departments[p.id - 14] || "Unisex";
  db.event = {
    active: true,
    title: "Winter Sale",
    photo: "/sample/varsity.webp",
    discount: 25,
    ends: 0,
    ids: db.items
      .filter((p) => [15, 16, 20, 21].includes(p.id) && p.state === "live")
      .map((p) => p.id),
  };
}
function samples() {
  const rows = [
    [
      "Vintage Bomber",
      599,
      "M–L",
      "Cropped",
      "Jackets",
      "Chest 42″ · Length 24″",
      "Light wear on cuffs.",
      ["jacket0", "flat0"],
    ],
    [
      "Hooded Puffer",
      649,
      "L–XL",
      "Baggy",
      "Jackets",
      "Chest 46″ · Length 28″",
      "Good condition.",
      ["jacket1", "flat1"],
    ],
    [
      "Parachute Jacket",
      499,
      "XL",
      "Baggy",
      "Jackets",
      "Chest 48″ · Length 29″",
      "Faint marks at the hem.",
      ["jacket2", "flat2"],
    ],
    [
      "Trekking Jacket",
      499,
      "XL",
      "Relaxed",
      "Jackets",
      "Chest 46″ · Length 28″",
      "Lightly worn.",
      ["jacket3"],
    ],
    [
      "Varsity Jacket",
      799,
      "M",
      "Boxy",
      "Jackets",
      "Chest 42″ · Length 25″",
      "Ribbed cuffs intact.",
      ["varsity"],
    ],
    [
      "Carpenter Jeans",
      699,
      "32",
      "Wide leg",
      "Denim",
      "Waist 32″ · Inseam 30″",
      "Fading at both knees.",
      ["2"],
    ],
    [
      "Cable Knit",
      549,
      "M",
      "Relaxed",
      "Knitwear",
      "Chest 40″ · Length 25″",
      "Slight pilling.",
      ["3"],
    ],
    [
      "Plaid Overshirt",
      449,
      "L",
      "Relaxed",
      "Tops",
      "Chest 44″ · Length 28″",
      "Very good.",
      ["4"],
    ],
    [
      "Washed Black Tee",
      349,
      "S",
      "Boxy",
      "Tops",
      "Chest 38″ · Length 24″",
      "Even fading.",
      ["5"],
    ],
    [
      "Denim Trucker",
      699,
      "M",
      "Regular",
      "Denim",
      "Chest 40″ · Length 25″",
      "Light wear at seams.",
      ["6"],
    ],
    [
      "Cargo Trousers",
      649,
      "30",
      "Straight",
      "Bottoms",
      "Waist 30″ · Inseam 29″",
      "Light wear at hem.",
      ["7"],
    ],
  ];
  const db = empty();
  db.items = rows.map(
    ([name, price, size, fit, category, measure, condition, photos], i) => ({
      id: 14 + i,
      name,
      price: price * 100,
      size,
      fit,
      category,
      measure,
      condition,
      photos: photos.map((x) => "/sample/" + x + ".webp"),
      care: "Check the garment label before washing.",
      included: i < 2,
      state: i === 3 ? "sold" : i === 4 || i === 10 ? "draft" : "live",
      featured: i === 0,
      discount: i === 0 ? 50 : 0,
      banner: i === 0,
      ends: 0,
      until: 0,
      created: Date.now() - i,
    }),
  );
  db.next = 25;
  updateSample(db);
  return { db, version: 1 };
}
async function snapshot() {
  let entry = await get(key);
  if (!entry) {
    entry = samples();
    await set(key, entry);
  }
  if (entry.db.event === undefined) {
    await update(key, (d) => {
      updateSample(d.db);
      return d;
    });
    entry = await get(key);
  }
  for (const p of entry.db.items) if (p.state === "teaser") p.state = "draft";
  return entry;
}
export async function demoRead(seller) {
  const { db, version } = await snapshot();
  if (db.settings.fee === undefined) db.settings.fee = 7900;
  return {
    db: seller ? db : { ...publicView(db), paymentMode: "demo" },
    version,
    now: Date.now(),
  };
}
export async function demoSave(action, version) {
  const result = await snapshot();
  if (result.version !== version)
    throw Error("Inventory changed. Refresh this page.");
  const next =
    action.type === "reset"
      ? samples()
      : {
          ...result,
          db: change(result.db, action, Date.now(), (s) =>
            /^data:image\/(webp|jpeg);base64,|^\/sample\//.test(s),
          ),
        };
  next.version = version + 1;
  await set(key, next);
  return next;
}
export async function demoQuote(ids) {
  return quote((await snapshot()).db, ids);
}

export async function demoPay(input) {
  let confirmation;
  await update(key, (result) => {
    const db = result.db;
    if (db.settings.fee === undefined) db.settings.fee = 7900;
    const request =
      input.requestId &&
      result.signedIn &&
      result.requests?.find((r) => r.id === input.requestId);
    const order = validateOrder(
      input.requestId ? offerCatalog(request) : db,
      input,
    );
    if (request) request.stage = "paid";
    const ref = crypto.randomUUID().replaceAll("-", "");
    const next = request
      ? db
      : input.ids.reduce((d, id) => change(d, { type: "sold", id }), db);
    confirmation = {
      ref,
      state: "paid",
      total: order.total,
      ids: input.ids,
      mode: "demo",
    };
    // Never retain typed customer data in the public demo.
    return {
      ...result,
      db: next,
      version: result.version + 1,
      orders: [
        {
          ...order,
          member: result.signedIn,
          request_id: input.requestId,
          delivery: example,
          created: Date.now(),
          ref,
          state: "paid",
          mode: "demo",
        },
        ...(result.orders || []),
      ],
    };
  });
  return confirmation;
}
export async function demoOrders(action) {
  if (action)
    await update(key, (result) => {
      const row = result.orders?.find((x) => x.ref === action.ref);
      if (row?.state === "paid") {
        row.state = "shipped";
        row.tracking = action.tracking;
        const request = result.requests?.find((r) => r.id === row.request_id);
        if (request) request.stage = "shipped";
      }
      return result;
    });
  const orders = (await snapshot()).orders || [];
  return {
    mode: "demo",
    orders,
    sales: {
      count: orders.length,
      gross: orders.reduce((a, o) => a + o.total, 0),
    },
  };
}

async function demoChange(a, seller) {
  await snapshot();
  await update(key, (d) => {
    d.profile ??= {
      name: "Sample Customer",
      email: "customer@example.com",
      addresses: [],
      wishlist: [],
    };
    d.requests ??= [];
    if (a.type === "login") d.signedIn = true;
    else if (a.type === "logout") d.signedIn = false;
    else if (!seller && !d.signedIn)
      throw Error("Open the sample profile first.");
    else if (a.type === "profile")
      Object.assign(d.profile, { name: a.name, addresses: a.addresses });
    else if (a.type === "mergeWishes")
      d.profile.wishlist = mergeWishes(d.profile.wishlist, a.ids);
    else if (a.type === "wish")
      d.profile.wishlist = toggle(d.profile.wishlist, a.id);
    else if (a.type === "create")
      d.requests.unshift({
        id: crypto.randomUUID(),
        created: Date.now(),
        details: details(a),
        stage: "new",
      });
    else {
      const i = d.requests.findIndex((r) => r.id === a.id);
      if (i < 0) throw Error("Request no longer available.");
      d.requests[i] = advance(d.requests[i], a, seller);
    }
    return d;
  });
}
export async function customer(a) {
  if (a) await demoChange(a, false);
  const d = await snapshot();
  return d.signedIn
    ? {
        ...d.profile,
        requests: d.requests || [],
        orders: (d.orders || []).filter((o) => o.member),
      }
    : null;
}
export async function requestQueue(a) {
  if (a) await demoChange(a, true);
  return (await snapshot()).requests || [];
}
