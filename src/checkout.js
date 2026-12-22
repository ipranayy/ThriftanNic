import { Problem, quote, requireThat, code } from "./store.js";
export const example = {
  name: "Sample Customer",
  phone: "9000000000",
  address: "12 Example Street",
  area: "Sample Colony",
  city: "Hyderabad",
  state: "Telangana",
  pin: "500001",
};
export function delivery(input) {
  const clean = (key, min, max) => {
    const v = typeof input?.[key] === "string" ? input[key].trim() : "";
    requireThat(
      v.length >= min && v.length <= max && !/[\x00-\x1f\x7f]/.test(v),
      "Check the delivery name and address.",
    );
    return v;
  };
  const phone = clean("phone", 10, 20)
    .replace(/[ ()-]/g, "")
    .replace(/^(\+91|91)(?=[6-9]\d{9}$)/, "");
  const pin = clean("pin", 6, 6);
  requireThat(
    /^[6-9]\d{9}$/.test(phone),
    "Enter a 10-digit Indian mobile number.",
  );
  requireThat(/^[1-9]\d{5}$/.test(pin), "Enter a valid 6-digit PIN code.");
  return {
    name: clean("name", 2, 80),
    phone,
    pin,
    address: clean("address", 5, 160),
    area: clean("area", 0, 100),
    city: clean("city", 2, 70),
    state: clean("state", 2, 70),
  };
}
export function summary(db, ids, now = Date.now()) {
  const q = quote(db, ids, now);
  const shipping = q.included ? 0 : (db.settings.fee ?? null);
  const lines = ids.map((id, i) => {
    const p = db.items.find((p) => p.id === id);
    return {
      id,
      code: code(id),
      name: p.name,
      size: p.size,
      price: q.prices[i],
    };
  });
  return {
    shipping,
    lines,
    total: shipping === null ? null : q.total + shipping,
  };
}
export function validateOrder(db, input, now = Date.now()) {
  const current = summary(db, input.ids, now);
  if (current.total === null)
    throw new Problem("Contact the seller to confirm delivery charges.");
  if (
    current.total !== input.total ||
    current.shipping !== input.shipping ||
    JSON.stringify(current.lines) !== JSON.stringify(input.lines)
  )
    throw new Problem(
      "Your bag changed. Check the latest prices before paying.",
      409,
    );
  return { ...current, delivery: delivery(input.delivery) };
}
