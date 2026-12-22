import { empty } from "../src/store.js";
export async function load(db) {
  const row = await db
    .prepare("SELECT body,version FROM catalog WHERE id=1")
    .first();
  const snap = row
    ? { db: JSON.parse(row.body), version: row.version }
    : { db: empty(), version: 0 };
  for (const p of snap.db.items) if (p.state === "teaser") p.state = "draft";
  return snap;
}
