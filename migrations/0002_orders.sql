CREATE TABLE IF NOT EXISTS orders (
 ref TEXT PRIMARY KEY,
 created INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','paid','shipped','expired','cancelled')),
 mode TEXT NOT NULL,
 link TEXT UNIQUE NOT NULL,
 total INTEGER NOT NULL,
 shipping INTEGER NOT NULL,
 lines TEXT NOT NULL CHECK(json_valid(lines)),
 delivery TEXT CHECK(delivery IS NULL OR json_valid(delivery)),
 stamp TEXT NOT NULL,
 shipped INTEGER
);
CREATE INDEX IF NOT EXISTS order_queue ON orders(state,expires);
CREATE INDEX IF NOT EXISTS order_history ON orders(created DESC);
