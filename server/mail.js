import { money } from "../src/store.js";
// Only send once funds are confirmed in live mode. No address in the message.
export async function confirmations(env) {
  if (!env.RESEND_API_KEY || !env.ORDER_FROM) return;
  const { results } = await env.DB.prepare(
    `SELECT ref,email,total FROM orders WHERE (mode='upi' OR (mode='live' AND ?=1)) AND email IS NOT NULL AND mailed IS NULL AND state IN ('paid','shipped') AND created>? ORDER BY created LIMIT 5`,
  )
    .bind(+(env.RAZORPAY_MODE === "live"), Date.now() - 23 * 3600000)
    .all();
  for (const o of results) {
    const number = o.ref.slice(0, 10).toUpperCase();
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": "paid-" + o.ref,
        },
        body: JSON.stringify({
          from: env.ORDER_FROM,
          to: [o.email],
          subject: "THRIFTANNIC · Order #" + number + " confirmed",
          text:
            "Thank you! We received " +
            money(o.total) +
            " for order #" +
            number +
            ". Keep this reference for any questions about delivery.\n\n" +
            env.SHOP_ORIGIN,
        }),
      });
      if (r.ok)
        await env.DB.prepare("UPDATE orders SET mailed=? WHERE ref=?")
          .bind(Date.now(), o.ref)
          .run();
    } catch {
      console.warn("Order confirmation deferred");
    }
  }
}
