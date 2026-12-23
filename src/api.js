async function call(path, body) {
  const res = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Check the server connection or sign in again.");
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
export const read = async (seller) =>
  __DEMO__
    ? (await import("./demo")).demoRead(seller)
    : call(seller ? "/admin/api/inventory" : "/api/shop");
export const commit = async (action, version) =>
  __DEMO__
    ? (await import("./demo")).demoSave(action, version)
    : call("/admin/api/inventory", { action, version });
export const recheck = async (ids) =>
  __DEMO__
    ? (await import("./demo")).demoQuote(ids)
    : call("/api/quote", { ids });
export async function photo(file, endpoint = "/admin/api/upload") {
  if (file.size > 25000000) throw Error("Choose a photo under 25 MB.");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  for (let size of [1440, 1120, 880, 660]) {
    const scale = Math.min(1, size / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const encode = (type) =>
      new Promise((resolve) => canvas.toBlob(resolve, type, 0.8));
    let blob = await encode("image/webp");
    // Some phone browsers fall back to PNG when asked to write WebP.
    if (blob?.type !== "image/webp") blob = await encode("image/jpeg");
    if (!blob || !["image/jpeg", "image/webp"].includes(blob.type)) continue;
    if (blob.size > 450000) continue;
    img.close();
    if (__DEMO__) return canvas.toDataURL(blob.type, 0.8);
    const res = await fetch(endpoint, {
      method: "POST",
      body: blob,
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data.url;
  }
  img.close();
  throw Error("Please choose a smaller image.");
}

export const pay = async (input) =>
  __DEMO__
    ? (await import("./demo")).demoPay(input)
    : call("/api/checkout", input);
export const receipt = (ref) => call("/api/receipt", { ref });
export const fetchOrders = async (action) =>
  __DEMO__
    ? (await import("./demo")).demoOrders(action)
    : call("/admin/api/orders", action);
export const customer = async (action) =>
  __DEMO__
    ? (await import("./demo")).customer(action)
    : call("/api/account", action);
export const requestQueue = async (action) =>
  __DEMO__
    ? (await import("./demo")).requestQueue(action)
    : call("/admin/api/requests", action);
export const logout = async () =>
  __DEMO__
    ? (await import("./demo")).customer({ type: "logout" })
    : call("/api/auth/logout", {});

export const submitUPI = (input) => call("/api/upi", input);
export const reviewCount = () => call("/admin/api/reviews");
