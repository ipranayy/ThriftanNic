import { requireThat, Problem } from "./store.js";
function text(s, max, min = 1) {
  const v = typeof s === "string" ? s.trim() : "";
  requireThat(
    v.length >= min && v.length <= max,
    "Check the required fields and their lengths.",
  );
  return v;
}
function images(list) {
  requireThat(
    Array.isArray(list) &&
      list.length > 0 &&
      list.length <= 5 &&
      list.every((x) => typeof x === "string"),
    "Add one to five photos.",
  );
  return list;
}
export function details(a) {
  const contact = text(a.contact, 120);
  requireThat(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ||
      /^(?:\+?91)?[6-9]\d{9}$/.test(contact.replace(/[ ()-]/g, "")),
    "Enter an email or Indian WhatsApp number.",
  );
  return {
    description: text(a.description, 500, 4),
    size: text(a.size, 32),
    budget: text(a.budget, 40),
    contact,
    photos: images(a.photos),
  };
}
export function advance(r, a, seller) {
  const states = seller
    ? {
        new: ["sourcing", "offered", "closed"],
        sourcing: ["offered", "closed"],
        offered: ["closed"],
        accepted: ["closed"],
      }
    : {
        new: ["closed"],
        sourcing: ["closed"],
        offered: ["accepted", "declined"],
        accepted: ["closed"],
      };
  if (!states[r.stage]?.includes(a.stage))
    throw new Problem("This request changed. Refresh and try again.", 409);
  let offer = r.offer;
  if (a.stage === "offered") {
    requireThat(
      Number.isSafeInteger(a.price) && a.price >= 100 && a.price <= 99999900,
      "Check the offer price.",
    );
    offer = {
      name: text(a.name, 70),
      size: text(a.size, 32),
      note: text(a.note, 500),
      price: a.price,
      photos: images(a.photos),
    };
  }
  return { ...r, stage: a.stage, offer };
}
export function offerCatalog(r) {
  requireThat(
    r?.stage === "accepted" && r.offer,
    "Accept the offer before paying.",
  );
  return {
    settings: { fee: 0 },
    items: [
      {
        id: r.id,
        name: r.offer.name,
        size: r.offer.size,
        price: r.offer.price,
        included: true,
        state: "live",
      },
    ],
  };
}
export function toggle(list, id) {
  requireThat(Number.isSafeInteger(id) && id > 0, "Select a product.");
  if (list.includes(id)) return list.filter((x) => x !== id);
  requireThat(list.length < 100, "Remove a saved piece before adding more.");
  return [id, ...list];
}
export function mergeWishes(saved, ids) {
  requireThat(
    Array.isArray(ids) &&
      ids.length <= 100 &&
      ids.every((id) => Number.isSafeInteger(id) && id > 0),
    "Check your favourites.",
  );
  const merged = [...new Set([...ids, ...saved])];
  requireThat(
    merged.length <= 100,
    "Remove some favourites before importing. You can save 100 pieces.",
  );
  return merged;
}
