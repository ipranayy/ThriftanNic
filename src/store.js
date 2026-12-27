// All currency calculations use integer paise. Promotion deadlines are UTC timestamps.
export const departments = ["Men", "Women", "Unisex"];
export const department = (p) => p.department || "Unisex";
export const categories = [
  "Jackets",
  "Denim",
  "Tops",
  "Bottoms",
  "Knitwear",
  "Other",
];
export const empty = () => ({
  items: [],
  next: 1,
  settings: { phone: "", shipping: "", returns: "", banner: "", hero: "" },
});
export const code = (id) =>
  typeof id === "string"
    ? "R" + id.slice(0, 8).toUpperCase()
    : "T" + String(id).padStart(3, "0");
export const money = (n) =>
  "₹" +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const expired = (p, now) =>
  p.state === "live" && !p.checkout && !!p.listUntil && p.listUntil <= now;
export const status = (p, now = Date.now()) =>
  expired(p, now)
    ? "draft"
    : p.state === "live" && (p.checkout || p.until > now)
      ? "reserved"
      : p.state;
export function liveEvent(db, now = Date.now()) {
  const e = db.event;
  return e?.active &&
    (!e.ends || e.ends > now) &&
    db.items.some(
      (p) => p.state === "live" && !expired(p, now) && e.ids.includes(p.id),
    )
    ? e
    : null;
}
// Keep event pricing separate so ending the sale restores the item's own offer.
export function eventPiece(db, p) {
  const e = db.event;
  return e?.active && p.state === "live" && e.ids.includes(p.id)
    ? {
        ...p,
        eventRate: e.discount,
        eventUntil: e.ends,
        eventRetail: !!e.showRetail,
      }
    : p;
}
const ownRate = (p, now) =>
  p.discount && (!p.ends || p.ends > now) ? p.discount : 0;
const eventRate = (p, now) =>
  p.eventRate && (!p.eventUntil || p.eventUntil > now) ? p.eventRate : 0;
export const percent = (p, now = Date.now()) =>
  Math.max(ownRate(p, now), eventRate(p, now));
export function offerEnd(p, now = Date.now()) {
  const main = ownRate(p, now),
    sale = eventRate(p, now);
  if (main && main === sale)
    return p.ends && p.eventUntil ? Math.max(p.ends, p.eventUntil) : 0;
  return sale > main ? p.eventUntil : p.ends;
}
export const price = (p, now = Date.now()) =>
  Math.round((p.price * (100 - percent(p, now))) / 100);
// A documented retail comparison is display metadata. It never participates
// in the price, the quote, or the inventory hold.
export function retailComparison(p, now = Date.now()) {
  const own = p.showRetail && (!p.retailEnds || p.retailEnds > now);
  const event = p.eventRetail && (!p.eventUntil || p.eventUntil > now);
  if ((!own && !event) || p.state === "sold" || !Number.isSafeInteger(p.retail))
    return null;
  const difference = p.retail - price(p, now);
  return difference > 0 ? { retail: p.retail, difference } : null;
}
export const ist = (ms) =>
  new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }) + " IST";
export const mins = (n) => Math.max(1, Math.ceil(n / 60000));
export function saleAnnouncement(p, now = Date.now()) {
  if (!p.banner || status(p, now) !== "live") return "";
  const off = ownRate(p, now);
  if (!off || off < percent(p, now)) return "";
  return p.ends
    ? `${off}% OFF · LIMITED TIME · ENDS ${ist(p.ends)}`
    : `${off}% OFF · SELECTED PIECES`;
}
export const validPhoto = (s) =>
  typeof s === "string" && /^\/media\/[a-f0-9-]{36}$/.test(s);
export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function requireThat(ok, msg) {
  if (!ok) throw new Problem(msg);
}
function string(s, max = 100, required = false) {
  const t = typeof s === "string" ? s.trim() : "";
  requireThat(
    t.length <= max && (!required || t.length > 0),
    "Check missing or overlong fields.",
  );
  return t;
}
export const shopContact = {
  contactEmail: "thriftannic@gmail.com",
  contactPhone: "919319664492",
};
function footerSettings(values, previous) {
  const field = (key, max) => string(values[key] ?? previous[key], max);
  const contactEmail = field("contactEmail", 254) || shopContact.contactEmail;
  const contactPhone =
    field("contactPhone", 24).replace(/[ +()-]/g, "") ||
    shopContact.contactPhone;
  requireThat(
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contactEmail),
    "Check your public contact email.",
  );
  requireThat(
    /^[1-9][0-9]{7,14}$/.test(contactPhone),
    "Check the public number and country code.",
  );
  const facebook = field("facebook", 500);
  if (facebook) {
    let url;
    try {
      url = new URL(facebook);
    } catch {
      throw new Problem("Check your Facebook link.");
    }
    requireThat(
      url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        ["facebook.com", "www.facebook.com", "m.facebook.com"].includes(
          url.hostname,
        ) &&
        url.pathname !== "/",
      "Use the full https://www.facebook.com/… page link.",
    );
  }
  return {
    contactEmail,
    contactPhone,
    facebook,
    terms: field("terms", 3000),
    privacy: field("privacy", 3000),
  };
}

function setRetailPrices(db, ids, value) {
  if (value.showRetail === undefined) return;
  requireThat(
    typeof value.showRetail === "boolean",
    "Choose whether to show retail prices.",
  );
  if (!value.showRetail) return;
  for (const item of db.items.filter((x) => ids.includes(x.id))) {
    const amount = value.retailPrices?.[item.id] ?? item.retail;
    requireThat(
      Number.isSafeInteger(amount) && amount >= 100 && amount <= 99999900,
      "Enter the original retail price for " + code(item.id) + ".",
    );
    if (item.checkout && amount !== item.retail)
      throw new Problem(
        "A piece is in checkout. Leave its retail price unchanged.",
        409,
      );
    item.retail = amount;
  }
}
export function change(input, a, now = Date.now(), photo = validPhoto) {
  const db = structuredClone(input),
    p = db.items.find((x) => x.id === a.id);
  if (
    p?.checkout ||
    (Array.isArray(a.ids) &&
      db.items.some((x) => x.checkout && a.ids.includes(x.id)))
  )
    throw new Problem(
      "This piece is in checkout. Check Orders before editing it.",
      409,
    );
  switch (a.type) {
    case "story": {
      const stories = (db.stories ??= []);
      const index = a.index;
      requireThat(
        index === -1 ||
          (Number.isInteger(index) && index >= 0 && index < stories.length),
        "Check the customer entry.",
      );
      if (a.remove === true) {
        requireThat(index !== -1, "Choose a published review.");
        stories.splice(index, 1);
      } else {
        const v = a.value;
        requireThat(
          v?.consent === true && typeof v.photo === "string" && photo(v.photo),
          "Confirm permission and add a photo.",
        );
        const story = {
          name: string(v.name, 50, true),
          review: string(v.review, 400, true),
          photo: v.photo,
        };
        if (index === -1) {
          requireThat(stories.length < 24, "Remove an older review first.");
          stories.unshift(story);
        } else stories[index] = story;
      }
      break;
    }
    case "event": {
      const v = a.value;
      requireThat(typeof v?.active === "boolean", "Choose a sale status.");
      const title = string(v.title, 40, true);
      const discount = v.discount ?? 0,
        ends = v.ends ?? 0;
      requireThat(
        Number.isInteger(discount) && discount >= 0 && discount <= 99,
        "Choose a discount from 0 to 99%.",
      );
      requireThat(
        Number.isSafeInteger(ends) &&
          ends >= 0 &&
          ends < 8640000000000000 &&
          (!v.active || !ends || ends > now),
        "Choose a future end time or clear the deadline.",
      );
      requireThat(!v.photo || photo(v.photo), "Check the event banner.");
      requireThat(
        Array.isArray(v.ids) &&
          new Set(v.ids).size === v.ids.length &&
          v.ids.length <= 200 &&
          v.ids.every((id) =>
            db.items.some((item) => item.id === id && item.state !== "sold"),
          ),
        "Choose up to 200 unsold pieces.",
      );
      requireThat(
        !v.active || v.ids.length > 0,
        "Select pieces before launching the sale.",
      );
      setRetailPrices(db, v.ids, v);
      db.event = {
        showRetail: v.showRetail ?? false,
        title,
        active: v.active,
        discount,
        ends,
        photo: v.photo || "",
        ids: v.ids,
      };
      break;
    }
    case "settings": {
      const s = a.value,
        phone = string(s.phone, 20).replace(/[ +()-]/g, "");
      requireThat(
        !phone || /^[1-9][0-9]{7,14}$/.test(phone),
        "Add the WhatsApp country code and number.",
      );
      requireThat(!s.hero || photo(s.hero), "Check the campaign image.");
      const fee = s.fee ?? null;
      requireThat(
        fee === null ||
          (Number.isSafeInteger(fee) && fee >= 0 && fee <= 999900),
        "Enter a valid flat delivery charge.",
      );
      const primary = string(s.upiPrimary, 90).toLowerCase(),
        backup = string(s.upiBackup, 90).toLowerCase(),
        name = string(s.upiName, 70);
      const validID = (v) =>
        /^[a-z0-9][a-z0-9._-]{1,63}@[a-z0-9][a-z0-9.-]{1,23}$/.test(v);
      requireThat(!primary || validID(primary), "Check the primary UPI ID.");
      requireThat(
        !backup || (validID(backup) && backup !== primary),
        "Enter a different, valid backup UPI ID.",
      );
      requireThat(
        !s.upiEnabled || (primary && name && !/[\x00-\x1f]/.test(name)),
        "Add the recipient name and primary UPI ID to enable checkout.",
      );
      db.settings = {
        ...footerSettings(s, db.settings),
        upiEnabled: !!s.upiEnabled,
        upiName: name,
        upiPrimary: primary,
        upiBackup: backup,
        fee,
        phone,
        hero: s.hero || "",
        shipping: string(s.shipping, 500),
        returns: string(s.returns, 500),
        banner: string(s.banner, 90),
      };
      break;
    }
    case "save": {
      const v = a.value;
      requireThat(!a.id || p, "Item no longer exists.");
      requireThat(categories.includes(v.category), "Choose a category.");
      requireThat(
        Number.isInteger(v.price) && v.price >= 100 && v.price <= 99999900,
        "Check the original price.",
      );
      requireThat(
        Array.isArray(v.photos) &&
          v.photos.length &&
          v.photos.length <= 5 &&
          v.photos.every(photo),
        "Add one to five photos.",
      );
      requireThat(
        v.department === undefined || departments.includes(v.department),
        "Choose Men, Women or Unisex.",
      );
      const listUntil = v.listUntil ?? p?.listUntil ?? 0;
      requireThat(
        listUntil === 0 ||
          (Number.isSafeInteger(listUntil) &&
            listUntil > now &&
            listUntil < 8640000000000000),
        "Choose a future listing deadline in India or clear it.",
      );
      if (p && expired(p, now)) {
        p.state = "draft";
        p.until = 0;
      }
      const values = {
        listUntil,
        department: v.department ?? department(p || {}),
        name: string(v.name, 70, true),
        size: string(v.size, 20, true),
        category: v.category,
        fit: string(v.fit, 32),
        price: v.price,
        measure: string(v.measure, 240),
        condition: string(v.condition, 250, true),
        care: string(v.care, 200),
        photos: v.photos,
        included: !!v.included,
      };
      if (p) Object.assign(p, values);
      else
        db.items.unshift({
          ...values,
          id: db.next++,
          created: now,
          state: a.publish ? "live" : "draft",
          until: 0,
          featured: false,
          discount: 0,
          ends: 0,
          banner: false,
        });
      break;
    }
    case "promote": {
      const ids = a.ids;
      requireThat(
        Array.isArray(ids) &&
          ids.length > 0 &&
          ids.length <= 200 &&
          ids.every((id) =>
            db.items.some((x) => x.id === id && x.state !== "sold"),
          ),
        "Select up to 200 unsold pieces.",
      );
      setRetailPrices(db, ids, a.value);
      for (const item of db.items.filter((x) => ids.includes(x.id))) {
        const {
          discount,
          ends,
          banner,
          featured,
          showRetail,
          retailEnds = 0,
        } = a.value;
        if (showRetail !== undefined) {
          requireThat(
            !showRetail ||
              retailEnds === 0 ||
              (Number.isSafeInteger(retailEnds) &&
                retailEnds > now &&
                retailEnds < 8640000000000000),
            "Choose a future comparison end time.",
          );
          item.showRetail = showRetail;
          item.retailEnds = showRetail ? retailEnds : 0;
        }
        if (featured !== undefined) item.featured = !!featured;
        if (discount !== undefined) {
          requireThat(
            Number.isInteger(discount) && discount >= 0 && discount < 100,
            "Discount must be from 1 to 99%, or off.",
          );
          requireThat(
            !ends ||
              (Number.isSafeInteger(ends) &&
                ends > now &&
                ends < 8640000000000000),
            "Choose a future expiry in IST.",
          );
          Object.assign(item, {
            discount,
            ends: discount ? ends || 0 : 0,
            banner: !!(discount && banner),
          });
        }
      }
      break;
    }
    case "publish": {
      const list = db.items.filter(
        (x) => a.ids?.includes(x.id) && status(x, now) === "draft",
      );
      requireThat(list.length > 0, "Select at least one draft.");
      for (const item of list) {
        if (item.listUntil && item.listUntil <= now) item.listUntil = 0;
        item.until = 0;
        item.state = "live";
        item.created = now;
      }
      db.items.sort((x, y) => y.created - x.created);
      break;
    }
    default: {
      requireThat(p, "Item no longer exists.");
      const current = status(p, now);
      if (a.type === "hide" && current === "live") {
        p.state = "draft";
        p.until = 0;
      } else if (a.type === "hold" && current === "live")
        p.until = now + 900000;
      else if (a.type === "release" && current === "reserved") p.until = 0;
      else if (a.type === "sold" && p.state === "live")
        Object.assign(p, {
          state: "sold",
          soldAt: now,
          showRetail: false,
          retailEnds: 0,
          listUntil: 0,
          until: 0,
          featured: false,
          discount: 0,
          ends: 0,
          banner: false,
        });
      else if (a.type === "restore" && current === "sold")
        Object.assign(p, { state: "live", soldAt: 0 });
      else if (a.type === "delete" && ["sold", "draft"].includes(current))
        db.items = db.items.filter((x) => x.id !== p.id);
      else
        throw new Problem(
          "This action is no longer available. Refresh inventory.",
          409,
        );
    }
  }
  if (db.event && ["delete", "sold"].includes(a.type))
    db.event.ids = db.event.ids.filter((id) => id !== p.id);
  return db;
}
export function publicView(db, now = Date.now()) {
  const e = liveEvent(db, now);
  const shown = new Set(
    db.items
      .filter((p) => p.state === "live" && !expired(p, now))
      .map((p) => p.id),
  );
  return {
    stories: db.stories || [],
    event: e ? { ...e, ids: e.ids.filter((id) => shown.has(id)) } : null,
    // Payee details are returned only to a checkout with an active hold.
    settings: Object.fromEntries(
      Object.entries(db.settings).filter(([k]) => !k.startsWith("upi")),
    ),
    items: db.items
      .filter((p) => shown.has(p.id) || p.state === "sold")
      .map((p) => (e ? eventPiece(db, p) : p))
      .map((p) => {
        const view = { ...p };
        if (p.checkout) view.checkout = true;
        if (!retailComparison(p, now)) delete view.retail;
        return view;
      }),
  };
}
export function quote(db, ids, now = Date.now()) {
  requireThat(
    Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= 20 &&
      new Set(ids).size === ids.length,
    "Choose between 1 and 20 unique items.",
  );
  const items = ids.map((id) => {
    const p = db.items.find((p) => p.id === id);
    return p && eventPiece(db, p);
  });
  if (items.some((p) => !p || status(p, now) !== "live"))
    throw new Problem("A piece is no longer available. Review your bag.", 409);
  const total = items.reduce((n, p) => n + price(p, now), 0),
    included = items.every((p) => p.included);
  const message = [
    "Hi THRIFTANNIC! Can you confirm these pieces?",
    ...items.map(
      (p) =>
        code(p.id) +
        " • " +
        p.name +
        " • " +
        p.size +
        " • " +
        money(price(p, now)),
    ),
    (included ? "Total " : "Subtotal ") +
      money(total) +
      (included ? " (shipping included)" : " + shipping"),
    "Please confirm availability and payment details.",
  ].join("\n");
  return {
    message,
    total,
    prices: items.map((p) => price(p, now)),
    included,
    phone: db.settings.phone,
  };
}
