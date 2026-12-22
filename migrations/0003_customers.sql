-- Run once after 0002_orders.
CREATE TABLE customers (
 id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
 addresses TEXT NOT NULL DEFAULT '[]', wishlist TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE sessions (
 token TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES customers(id), expires INTEGER NOT NULL
);
CREATE TABLE requests (
 id TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES customers(id), created INTEGER NOT NULL,
 updated INTEGER NOT NULL, stage TEXT NOT NULL, details TEXT NOT NULL, offer TEXT
);
CREATE INDEX buyer_requests ON requests(buyer,created DESC);
CREATE TABLE request_images (
 id TEXT PRIMARY KEY, buyer TEXT NOT NULL, role TEXT NOT NULL, created INTEGER NOT NULL,
 mime TEXT NOT NULL, data BLOB NOT NULL, bytes INTEGER NOT NULL, request_id TEXT
);
CREATE INDEX customer_uploads ON request_images(buyer,created);
ALTER TABLE orders ADD COLUMN buyer TEXT;
ALTER TABLE orders ADD COLUMN request_id TEXT;
ALTER TABLE orders ADD COLUMN tracking TEXT;
ALTER TABLE orders ADD COLUMN email TEXT;
ALTER TABLE orders ADD COLUMN mailed INTEGER;
CREATE UNIQUE INDEX active_offer ON orders(request_id) WHERE state IN ('pending','paid','shipped');
CREATE INDEX buyer_orders ON orders(buyer,created DESC);
