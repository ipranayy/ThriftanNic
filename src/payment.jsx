import { UPIPanel, Review, Support, rememberOrder } from "./upi";
import React, { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Check,
  Package,
  Truck,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { money, ist, status } from "./store";
import { summary, delivery, example } from "./checkout";
import { pay, receipt, fetchOrders } from "./api";

const short = (ref) => ref.slice(0, 10).toUpperCase();
const fields = [
  ["name", "Full name", "name", 80],
  ["phone", "Mobile number (+91)", "tel-national", 20],
  ["address", "House, street and locality", "address-line1", 160],
  ["area", "Landmark or area (optional)", "address-line2", 100],
  ["city", "City or town", "address-level2", 70],
  ["state", "State or union territory", "address-level1", 70],
  ["pin", "PIN code", "postal-code", 6],
];
export function initialReference() {
  if (__DEMO__) return "";
  const ref = new URLSearchParams(location.search).get(
    "razorpay_payment_link_reference_id",
  );
  if (ref && /^[0-9a-f]{32}$/.test(ref)) return ref;
  try {
    return sessionStorage.getItem("thrift-payment") || "";
  } catch {
    return "";
  }
}
function forget() {
  if (!__DEMO__) {
    try {
      sessionStorage.removeItem("thrift-payment");
    } catch {}
    if (
      new URLSearchParams(location.search).has(
        "razorpay_payment_link_reference_id",
      )
    )
      history.replaceState(null, "", location.pathname);
  }
}
export function AddressFields({ value }) {
  return (
    <div className="addressGrid">
      {fields.map(([key, label, complete, max]) => (
        <label
          key={key}
          className={["city", "pin"].includes(key) ? "half" : ""}
        >
          <input
            placeholder=" "
            name={key}
            type={key === "phone" ? "tel" : "text"}
            inputMode={key === "pin" ? "numeric" : undefined}
            maxLength={max}
            autoComplete={__DEMO__ ? "off" : "shipping " + complete}
            defaultValue={value[key] || ""}
            required={key !== "area"}
            pattern={key === "pin" ? "[1-9][0-9]{5}" : undefined}
          />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}
export function Delivery({
  account,
  requestId,
  ids,
  db,
  now,
  refresh,
  back,
  done,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [method, choose] = useState(db.upi ? "upi" : "razorpay");
  const manual = method === "upi";
  const [selected, pick] = useState(account?.addresses?.length ? "0" : "");
  const [prices] = useState(() => summary(db, ids, now));
  const valid = ids.every((id) =>
    db.items.some((x) => x.id === id && status(x, now) === "live"),
  );
  const outdated =
    !valid || JSON.stringify(summary(db, ids, now)) !== JSON.stringify(prices);
  async function submit(e) {
    e.preventDefault();
    if (busy || outdated) return;
    setError("");
    setBusy(true);
    try {
      const address = delivery(
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      const result = await pay({
        ...prices,
        method,
        ids,
        requestId,
        email: e.currentTarget.elements.email?.value,
        delivery: address,
      });
      if (__DEMO__) {
        done(result);
        return;
      }
      try {
        sessionStorage.setItem("thrift-payment", result.ref);
      } catch {}
      if (result.mode === "upi") {
        rememberOrder(result.ref);
        done(result);
        return;
      }
      location.assign(result.url);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      refresh();
    }
  }
  return (
    <form
      className="stack delivery"
      onSubmit={submit}
      autoComplete={__DEMO__ ? "off" : "on"}
    >
      <div className="journey">
        <Check size={14} /> Bag <span /> <strong>01 Delivery</strong>
        <span />
        02 Payment
      </div>
      {__DEMO__ ? (
        <div className="notice">
          Practice checkout · Sample details only. No charge or real order. The
          demo uses a fictional address in Orders.
        </div>
      ) : (
        !manual &&
        db.paymentMode === "test" && (
          <div className="notice">
            Razorpay test mode · Use sample details only.
          </div>
        )
      )}
      {db.upi && db.paymentMode === "live" && (
        <label>
          Payment method
          <select value={method} onChange={(e) => choose(e.target.value)}>
            <option value="upi">Direct UPI</option>
            <option value="razorpay">Razorpay</option>
          </select>
        </label>
      )}
      <h3>Deliver to India</h3>
      {account?.addresses.length > 0 && (
        <label>
          Use saved address
          <select value={selected} onChange={(e) => pick(e.target.value)}>
            {account.addresses.map((a, i) => (
              <option value={i} key={i}>
                {a.city} · {a.address}
              </option>
            ))}
            <option value="">New address</option>
          </select>
        </label>
      )}
      <AddressFields
        key={selected}
        value={
          (selected !== "" && account?.addresses[selected]) ||
          (__DEMO__ ? example : { name: account?.name })
        }
      />
      {db.emailEnabled && (
        <label>
          Receipt email (optional)
          <input
            type="email"
            name="email"
            maxLength={160}
            defaultValue={account?.email || ""}
          />
        </label>
      )}
      <div className="receipt">
        {prices.lines.map((l) => (
          <div key={l.id}>
            {l.name} · {l.size} <span>{money(l.price)}</span>
          </div>
        ))}
        <div>
          Delivery{" "}
          <span>{prices.shipping ? money(prices.shipping) : "Included"}</span>
        </div>
        <strong>
          Total <b>{money(prices.total)}</b>
        </strong>
      </div>
      {db.settings.shipping && <small>{db.settings.shipping}</small>}
      {db.settings.returns && <small>Returns · {db.settings.returns}</small>}
      {!__DEMO__ && (
        <small>
          We use your contact and address to fulfil this order and share
          delivery details with the courier.{" "}
          {manual
            ? "We’ll hold your pieces for 15 minutes. Submit your UPI reference to keep them reserved during our 4–5 hour review."
            : "Razorpay handles payment. Your pieces are held for 20 minutes once checkout opens."}
        </small>
      )}
      {outdated && (
        <p className="error">
          Your bag changed. Go back to review your items and prices.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" disabled={busy || outdated}>
        <LockKeyhole size={17} />
        {busy
          ? "Checking stock…"
          : __DEMO__
            ? "Simulate payment · " + money(prices.total)
            : manual
              ? "Continue to UPI · " + money(prices.total)
              : "Pay " + money(prices.total) + " with Razorpay"}
      </button>
      <button type="button" className="link" disabled={busy} onClick={back}>
        {requestId ? "Back to requests" : "Back to bag"}
      </button>
    </form>
  );
}
export function Confirmation({ initial, finish, close, phone, now }) {
  const [result, set] = useState(initial),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const ran = useRef(false);
  function accept(r) {
    fail("");
    set(r);
    if (r.state !== "pending") {
      forget();
      finish(r);
    }
  }
  function leave() {
    forget();
    close();
  }
  async function check() {
    wait(true);
    fail("");
    try {
      const r = await receipt(initial.ref);
      accept(r);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!initial.state && !ran.current) {
      ran.current = true;
      check();
    }
  }, []);
  if (result.mode === "upi")
    return (
      <UPIPanel
        result={result}
        {...{ phone, now, busy, check, error, leave }}
        onResult={accept}
      />
    );
  const paid = ["paid", "shipped"].includes(result.state);
  const pending = !result.state || result.state === "pending";
  return (
    <div className="stack confirmation">
      <Package size={40} className="wine" />
      <h2>
        {paid
          ? result.mode === "demo"
            ? "Demo order placed"
            : result.mode === "test"
              ? "Test payment confirmed"
              : "Payment confirmed"
          : pending
            ? busy
              ? "Checking payment…"
              : "Awaiting confirmation"
            : "Payment link closed"}
      </h2>
      <div className="receipt">
        <div>
          Order <b>#{short(result.ref)}</b>
        </div>
        {result.total != null && (
          <strong>
            Total <b>{money(result.total)}</b>
          </strong>
        )}
      </div>
      {paid ? (
        <p>
          {result.mode === "demo"
            ? "No money moved. Open Seller dashboard → Orders to see the sample shipment."
            : result.mode === "test"
              ? "Test order only. No shipment is due."
              : "Save your order number. The seller will use your delivery details to send your pieces."}
        </p>
      ) : pending ? (
        <p>
          Already paid? Please wait for confirmation before trying again. Keep
          your order number for the seller.
        </p>
      ) : (
        <p>
          This link expired or was cancelled. Check availability again in your
          bag.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {pending && (
        <button className="btn" disabled={busy} onClick={check}>
          Check payment status
        </button>
      )}
      {!__DEMO__ && <Support phone={phone} order={initial.ref} />}
      <button
        className={pending ? "link" : "btn"}
        onClick={() => {
          forget();
          close();
        }}
      >
        Continue shopping <ArrowRight size={18} />
      </button>
    </div>
  );
}
export function Orders({ refresh }) {
  const [query, search] = useState("");
  const [data, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function reload(action) {
    wait(true);
    fail("");
    try {
      set(await fetchOrders(action));
      refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    reload();
  }, []);
  const term = query.toLowerCase().replace(/^\s*#/, "").trim();
  const visible = data?.orders.filter(
    (o) =>
      !term ||
      [short(o.ref), o.utr, o.delivery?.name, o.delivery?.phone].some((v) =>
        v?.toLowerCase().includes(term),
      ),
  );
  return (
    <div className="stack orderList">
      <div className="orderHeading">
        <h3>
          {data?.upi
            ? "Orders"
            : data?.mode === "demo"
              ? "Sample orders"
              : data?.mode === "test"
                ? "Test orders"
                : "Online orders"}
        </h3>
        <button className="link" disabled={busy} onClick={() => reload()}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {data?.sales && (
        <div className="receipt">
          <div>
            {data.mode === "demo" ? "Sample sales" : "Live sales"} ·{" "}
            {data.sales.count} orders
          </div>
          <strong>
            Gross collected <b>{money(data.sales.gross)}</b>
          </strong>
          <small>Includes delivery, before fees and refunds</small>
        </div>
      )}
      {data?.orders.some((o) => o.state === "review") && (
        <div className="reviewNotify" role="status">
          {data.orders.filter((o) => o.state === "review").length} awaiting
          payment review
        </div>
      )}
      {data && !data.mode && !data.upi && (
        <p className="notice">
          Direct UPI is off or the shop origin is missing. Check Store settings
          and SHOP_ORIGIN.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {busy && !data && <p>Loading orders…</p>}
      {data && !data.orders.length && <p>No online orders yet.</p>}
      {!!data?.orders.length && (
        <label>
          Find an order
          <input
            type="search"
            autoComplete="off"
            value={query}
            placeholder="Order number, UTR, name or phone"
            onChange={(e) => search(e.target.value)}
          />
          {data.orders.length === 100 && (
            <small>Searching the 100 orders shown</small>
          )}
        </label>
      )}
      {!!data?.orders.length && !visible.length && (
        <p role="status">No matches in the orders shown.</p>
      )}
      {visible?.map((o) => {
        const d = o.delivery;
        return (
          <article
            key={o.ref}
            className={"shipment " + (o.state === "review" ? "forReview" : "")}
          >
            <div className="orderHeading">
              <b>#{short(o.ref)}</b>
              <span className="stateLabel">
                {o.mode !== "live" && o.mode + " · "}
                {o.state === "review"
                  ? "Needs review"
                  : o.state === "cancelled"
                    ? "Declined"
                    : o.state}
              </span>
            </div>
            <small>{ist(o.created)}</small>
            {o.lines.map((l) => (
              <div key={l.id} className="orderHeading">
                <span>
                  {l.code} · {l.name} · {l.size}
                </span>
                <b>{money(l.price)}</b>
              </div>
            ))}
            <div className="orderHeading">
              <small>Delivery {money(o.shipping)}</small>
              <strong>Total {money(o.total)}</strong>
            </div>
            {o.link && <small>Razorpay · {o.link}</small>}
            {o.state === "review" && (
              <Review order={o} busy={busy} decide={reload} />
            )}
            {o.utr && o.state !== "review" && (
              <small>UPI reference · {o.utr}</small>
            )}
            {o.mode === "upi" && o.state === "pending" && (
              <small>
                Waiting for a UPI reference · Hold ends {ist(o.expires)}
              </small>
            )}
            {o.mode !== "upi" && o.state === "pending" && (
              <small>
                Payment pending · Link ends {ist(o.expires)}. Wait for
                confirmation before shipping.
              </small>
            )}
            {d && (
              <address>
                <b>{d.name}</b>
                <br />
                +91 {d.phone}
                <br />
                {[d.address, d.area, d.city, d.state, d.pin]
                  .filter(Boolean)
                  .join(", ")}
              </address>
            )}
            {o.tracking && <p>Tracking · {o.tracking}</p>}
            {o.state === "paid" && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (confirm("Mark order #" + short(o.ref) + " shipped?"))
                    reload({
                      type: "ship",
                      ref: o.ref,
                      tracking: e.currentTarget.elements.tracking.value,
                    });
                }}
              >
                <label>
                  Courier and tracking number
                  <input
                    name="tracking"
                    maxLength={100}
                    placeholder="Optional"
                  />
                </label>
                <button className="btn" disabled={busy}>
                  <Truck size={18} />
                  {["live", "upi"].includes(o.mode)
                    ? "Mark shipped"
                    : "Simulate shipment"}
                </button>
              </form>
            )}
          </article>
        );
      })}
    </div>
  );
}
