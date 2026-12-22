import { createRemoteJWKSet, jwtVerify } from "jose";
import { Problem, requireThat } from "../src/store.js";
const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const seconds = 30 * 86400;
const random = () => crypto.randomUUID().replaceAll("-", "");
const cookie = (name, value, age) =>
  "__Host-" +
  name +
  "=" +
  value +
  "; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=" +
  age;
function get(req, name) {
  return req.headers
    .get("Cookie")
    ?.split(/; */)
    .find((v) => v.startsWith("__Host-" + name + "="))
    ?.split("=")[1];
}
function redirect(to, cookies) {
  const headers = new Headers({
    Location: to,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers });
}
export const ready = (env, url) =>
  !!(
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    url.origin === env.SHOP_ORIGIN &&
    url.protocol === "https:"
  );
export async function identity(env, req) {
  const token = get(req, "buyer");
  if (!token || !/^[a-f0-9]{32}$/.test(token)) return null;
  return (
    (
      await env.DB.prepare(
        "SELECT buyer FROM sessions WHERE token=? AND expires>?",
      )
        .bind(token, Date.now())
        .first()
    )?.buyer || null
  );
}
export async function auth(env, req, url) {
  if (!ready(env, url))
    throw new Problem("Google sign-in is not configured.", 503);
  const redirect_uri = env.SHOP_ORIGIN + "/api/auth/callback";
  if (url.pathname === "/api/auth/logout" && req.method === "POST") {
    await env.DB.prepare("DELETE FROM sessions WHERE token=?")
      .bind(get(req, "buyer") || "")
      .run();
    return Response.json(
      { ok: true },
      {
        headers: {
          "Set-Cookie": cookie("buyer", "", 0),
          "Cache-Control": "no-store",
        },
      },
    );
  }
  if (req.method !== "GET") throw new Problem("Use sign-in from the shop.");
  if (url.pathname === "/api/auth/google") {
    const state = random(),
      nonce = random(),
      target =
        url.searchParams.get("next") === "request" ? "request" : "account";
    const query = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri,
      response_type: "code",
      scope: "openid email profile",
      state,
      nonce,
      prompt: "select_account",
    });
    return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + query, [
      cookie("login", [state, nonce, target].join("."), 600),
    ]);
  }
  const [state, nonce, next] = (get(req, "login") || "").split(".");
  const clear = cookie("login", "", 0);
  const code = url.searchParams.get("code");
  if (
    url.pathname !== "/api/auth/callback" ||
    !code ||
    !nonce ||
    !state ||
    state !== url.searchParams.get("state")
  )
    return redirect("/#login-error", [clear]);
  let profile;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code,
        redirect_uri,
        grant_type: "authorization_code",
      }),
    });
    if (!res.ok) throw Error();
    const { payload } = await jwtVerify((await res.json()).id_token, keys, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: env.GOOGLE_CLIENT_ID,
      requiredClaims: ["exp", "iat", "sub", "email", "nonce"],
    });
    requireThat(
      payload.email_verified === true &&
        payload.nonce === nonce &&
        (!payload.azp || payload.azp === env.GOOGLE_CLIENT_ID),
      "Invalid sign-in.",
    );
    profile = payload;
  } catch {
    return redirect("/#login-error", [clear]);
  }
  const token = random();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO customers(id,email,name) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email",
    ).bind(
      profile.sub,
      profile.email,
      (profile.name || profile.email).slice(0, 80),
    ),
    env.DB.prepare(
      "INSERT INTO sessions(token,buyer,expires) VALUES(?,?,?)",
    ).bind(token, profile.sub, Date.now() + seconds * 1000),
  ]);
  return redirect(next === "request" ? "/#request" : "/#account", [
    clear,
    cookie("buyer", token, seconds),
  ]);
}
