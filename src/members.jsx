import React, { useState, useEffect } from "react";
import {
  Heart,
  Package,
  ScanLine,
  MapPin,
  UserRound,
  ArrowRight,
  Plus,
  Camera,
  X,
  ImagePlus,
} from "lucide-react";
import { photo, requestQueue, logout } from "./api";
import { delivery, example } from "./checkout";
import { money, ist, code } from "./store";
import { Support } from "./upi";
import { AddressFields } from "./payment";
import { details } from "./requests";

export function RequestBanner({ open }) {
  return (
    <button className="sourceBanner" onClick={open}>
      <div>
        <small>Custom requests</small>
        <b>CAN’T FIND YOUR FIT?</b>
        <span>
          <ImagePlus size={17} /> Request a piece
        </span>
      </div>
      <div className="cutout">
        <img
          loading="lazy"
          src="/source.webp"
          alt="Green and cream varsity jacket"
        />
      </div>
    </button>
  );
}
function Upload({ files, set, sellerId, loading, wait }) {
  const [over, hover] = useState(false);
  async function add(list) {
    if (loading || !list.length) return;
    if (list.some((f) => !f.type.startsWith("image/")))
      return alert("Choose image files only.");
    if (list.length + files.length > 5)
      return alert("Choose up to five photos.");
    wait(true);
    try {
      const next = [...files];
      for (const f of list)
        next.push(
          await photo(
            f,
            sellerId
              ? "/admin/api/reference/" + sellerId
              : "/api/reference/upload",
          ),
        );
      set(next);
    } catch (e) {
      alert(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="uploadBox">
      <div className="refs">
        {files.map((url, i) => (
          <div key={i}>
            <img src={image(url, !!sellerId)} alt={"Photo " + (i + 1)} />
            <button
              type="button"
              disabled={loading}
              aria-label={"Remove photo " + (i + 1)}
              onClick={() => set(files.filter((_, j) => i !== j))}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
      {files.length < 5 && (
        <label
          className={"upload" + (over ? " dragging" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault();
            hover(false);
            add(Array.from(e.dataTransfer.files));
          }}
        >
          <Camera size={19} />
          {loading
            ? "Compressing…"
            : sellerId
              ? "Add garment photos"
              : "Drop or choose photos · 1–5"}
          <input
            type="file"
            multiple
            disabled={loading}
            accept="image/*"
            onChange={(e) => {
              add(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
        </label>
      )}
      {__DEMO__ && !files.length && (
        <button
          className="link"
          type="button"
          disabled={loading}
          onClick={() =>
            set([sellerId ? "/sample/flat0.webp" : "/sample/jacket0.webp"])
          }
        >
          Use a sample photo
        </button>
      )}
    </div>
  );
}
const image = (key, seller) =>
  __DEMO__ ? key : (seller ? "/admin/api/reference/" : "/api/reference/") + key;
function Gallery({ photos, seller }) {
  const [large, pick] = useState(null);
  return (
    <>
      <div className="refs">
        {photos.map((key, i) => (
          <button
            key={i}
            type="button"
            onClick={() => pick(large === key ? null : key)}
            aria-label={"Inspect photo " + (i + 1)}
          >
            <img src={image(key, seller)} loading="lazy" alt="Garment" />
          </button>
        ))}
      </div>
      {large && (
        <button className="inspect" onClick={() => pick(null)}>
          <img src={image(large, seller)} alt="Garment detail" />
        </button>
      )}
    </>
  );
}
function RequestForm({ run, busy, account, offer }) {
  const [budget, price] = useState("");
  const [files, set] = useState([]),
    [loading, wait] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        try {
          if (offer)
            run({
              id: offer.id,
              stage: "offered",
              ...data,
              photos: files,
              price: Math.round(Number(data.price) * 100),
            });
          else run({ type: "create", ...details({ ...data, photos: files }) });
        } catch (err) {
          alert(err.message);
        }
      }}
    >
      {!offer && (
        <p>
          Send a reference and your budget. We’ll look for a match. Pay only if
          you accept an offer.
        </p>
      )}
      {__DEMO__ && (
        <small className="notice">
          Practice only · Use sample details. Photos and requests stay in this
          browser.
        </small>
      )}
      <Upload {...{ files, set, loading, wait }} sellerId={offer?.id} />
      {offer ? (
        <>
          <label>
            Garment name
            <input name="name" required maxLength={70} />
          </label>
          <label>
            Condition, measurements and flaws
            <textarea name="note" required maxLength={500} />
          </label>
        </>
      ) : (
        <label>
          What are you looking for?
          <textarea
            required
            name="description"
            minLength={4}
            maxLength={500}
            placeholder="Black cropped bomber, silver zip, light wear is fine…"
          />
        </label>
      )}
      <div className="fitFields">
        <label>
          Size
          <input
            name="size"
            required
            placeholder="M / 40″"
            maxLength={32}
            defaultValue={offer?.details.size}
          />
        </label>
        {offer ? (
          <label>
            Delivered price (₹)
            <input
              name="price"
              required
              type="number"
              min="1"
              max="999999"
              step=".01"
            />
          </label>
        ) : (
          <label>
            Budget (₹)
            <input
              name="budget"
              value={budget}
              onChange={(e) => price(e.target.value)}
              required
              maxLength={40}
              placeholder="500–1,500"
            />
          </label>
        )}
      </div>
      {!offer && (
        <>
          <div className="priceGuide">
            <input
              aria-label="Set maximum budget in rupees"
              type="range"
              min="250"
              max="5000"
              step="50"
              value={Number(budget) || 250}
              onChange={(e) => price(e.target.value)}
            />
            <small>₹250</small>
            <small>₹5,000</small>
          </div>
          <label>
            Email or WhatsApp
            <input
              name="contact"
              required
              maxLength={120}
              defaultValue={account.email}
            />
          </label>
          <small>
            Only you and the seller can see your request in the shop. Upload
            clothing photos only. Availability depends on what the seller can
            source.
          </small>
        </>
      )}
      <button className="btn" disabled={busy || loading || !files.length}>
        {offer ? "Send offer" : "Request my fit"}
        <ArrowRight size={17} />
      </button>
    </form>
  );
}
const labels = {
  new: "New",
  sourcing: "Sourcing",
  offered: "Offer ready",
  accepted: "Accepted",
  pending: "Payment pending",
  review: "Under review",
  cancelled: "Declined",
  paid: "Paid",
  shipped: "Shipped",
  declined: "Declined",
  closed: "Closed",
};
function RequestCard({ r, run, busy, seller = false, checkout, online }) {
  const [editing, edit] = useState(false);
  const d = r.details,
    o = r.offer;
  function act(stage, label, primary = false) {
    return (
      <button
        disabled={busy}
        className={primary ? "btn" : "link"}
        onClick={() => {
          if (!["declined", "closed"].includes(stage) || confirm(label + "?"))
            run({ id: r.id, stage });
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <article className="shipment">
      <div className="orderHeading">
        <b>{code(r.id)}</b>
        <span className="stateLabel">{labels[r.stage]}</span>
      </div>
      <small>{ist(r.created)}</small>
      <Gallery photos={d.photos} seller={seller} />
      <p>{d.description}</p>
      <b>
        {d.size} · Budget ₹{d.budget}
      </b>
      <small>{d.contact}</small>
      {o && (
        <div className="offer">
          <small>Seller’s offer · Shipping included</small>
          <h3>
            {o.name} · {money(o.price)}
          </h3>
          <Gallery photos={o.photos} seller={seller} />
          <p>
            {o.size} · {o.note}
          </p>
        </div>
      )}
      {seller && r.stage === "new" && act("sourcing", "Start sourcing", true)}
      {seller &&
        ["new", "sourcing"].includes(r.stage) &&
        (editing ? (
          <RequestForm offer={r} run={run} busy={busy} />
        ) : (
          <button className="link" onClick={() => edit(true)}>
            Add photos & quote
          </button>
        ))}
      {!seller && r.stage === "offered" && (
        <>
          {act("accepted", "Accept offer", true)}
          {act("declined", "Decline offer")}
        </>
      )}
      {!seller &&
        r.stage === "accepted" &&
        (online ? (
          <button className="btn" onClick={() => checkout(r)}>
            Checkout · {money(o.price)}
          </button>
        ) : (
          <small>
            Online payment is currently unavailable. Contact the store before
            proceeding.
          </small>
        ))}
      {["new", "sourcing", "accepted"].includes(r.stage) ||
      (seller && r.stage === "offered")
        ? act("closed", seller ? "Close request" : "Cancel request")
        : null}
    </article>
  );
}
export function RequestQueue() {
  const [rows, set] = useState([]),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function run(a) {
    wait(true);
    fail("");
    try {
      set(await requestQueue(a));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run();
  }, []);
  return (
    <div className="stack">
      <div className="orderHeading">
        <h3>Custom requests</h3>
        <button disabled={busy} className="link" onClick={() => run()}>
          Refresh
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {!busy && !rows.length && <p>No requests yet.</p>}
      {rows.map((r) => (
        <RequestCard key={r.id} r={r} seller run={run} busy={busy} />
      ))}
    </div>
  );
}
function Profile({ account, run, busy }) {
  const [edit, set] = useState(null);
  const addresses = account.addresses;
  if (edit !== null)
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const next = [...addresses];
            next[edit] = delivery(
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (
              await run({
                type: "profile",
                name: account.name,
                addresses: next,
              })
            )
              set(null);
          } catch (err) {
            alert(err.message);
          }
        }}
      >
        <h3>Delivery address</h3>
        <AddressFields
          value={
            addresses[edit] || (__DEMO__ ? example : { name: account.name })
          }
        />
        <button className="btn" disabled={busy}>
          Save address
        </button>
        <button type="button" onClick={() => set(null)}>
          Cancel
        </button>
      </form>
    );
  return (
    <>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run({
            type: "profile",
            name: e.currentTarget.elements.display.value,
            addresses,
          });
        }}
      >
        <label>
          Display name
          <input
            name="display"
            defaultValue={account.name}
            maxLength={80}
            required
          />
        </label>
        <button disabled={busy} className="link">
          Update name
        </button>
      </form>
      <h3 className="addressTitle">
        <MapPin size={19} /> Saved addresses{" "}
        <small>{addresses.length} / 3</small>
      </h3>
      {addresses.map((a, i) => (
        <div key={i} className="notice addressCard">
          <b>{a.name}</b> · {a.phone}
          <p>
            {[a.address, a.area, a.city, a.state, a.pin]
              .filter(Boolean)
              .join(", ")}
          </p>
          <div className="orderHeading">
            <button className="link" onClick={() => set(i)}>
              Edit
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={() =>
                run({
                  type: "profile",
                  name: account.name,
                  addresses: addresses.filter((_, k) => k !== i),
                })
              }
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      {addresses.length < 3 && (
        <button className="btn" onClick={() => set(addresses.length)}>
          <Plus size={18} /> Add address
        </button>
      )}
    </>
  );
}
export function Member({
  account,
  db,
  run,
  view,
  open,
  busy,
  error,
  checkout,
  track,
}) {
  if (!account)
    return (
      <div className="member entry">
        <div className="look">
          <span>THRIFTANNIC / 01</span>
          <b>
            ONE OF
            <br />
            ONE.
          </b>
        </div>
        <div className="entryCopy stack">
          <small className="folio">THRIFTANNIC &nbsp; / &nbsp; MEMBERS</small>
          <h2>{view === "request" ? "Find your fit" : "Your wardrobe"}</h2>
          <p>
            {view === "request"
              ? "Share inspiration photos and review a private offer before you pay."
              : "Keep your favourites, track orders and request one-of-a-kind pieces."}
          </p>
          {__DEMO__ ? (
            <>
              <div className="notice">
                Try a sample profile on this device. Use fictional details only.
              </div>
              <button
                className="btn"
                disabled={busy}
                onClick={() => run({ type: "login" })}
              >
                Use sample profile
              </button>
            </>
          ) : db.google ? (
            <a
              className="btn"
              href={
                "/api/auth/google?next=" +
                (view === "request" ? "request" : "account")
              }
            >
              Continue with Google <ArrowRight size={19} />
            </a>
          ) : (
            <p>Sign-in is currently unavailable.</p>
          )}
          {error && <p className="error">{error}</p>}
          <small>You can still shop as a guest.</small>
        </div>
      </div>
    );
  const requests = account.requests;
  const saved =
    error?.startsWith("Request sent.") || error === "Profile saved.";
  return (
    <div className="stack member">
      <div className="orderHeading identity">
        <div>
          <small className="folio">THRIFTANNIC &nbsp; / &nbsp; MEMBER</small>
          <h3>{account.name}</h3>
          <small>{account.email}</small>
        </div>
        <button
          className="link"
          onClick={async () => {
            await logout();
            location.replace("/");
          }}
        >
          Sign out
        </button>
        <i aria-hidden="true" />
      </div>
      <div className="memberNav">
        {[
          ["account", "Profile", UserRound],
          ["wishlist", "Favourites", Heart],
          ["history", "Orders", Package],
          ["requests", "Requests", ScanLine],
        ].map(([key, label, Icon]) => (
          <button
            aria-pressed={
              key === view || (view === "request" && key === "requests")
            }
            key={key}
            onClick={() => open(key)}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p
          className={saved ? "savedNote" : "error"}
          role={saved ? "status" : "alert"}
        >
          {error}
        </p>
      )}
      {view === "account" && <Profile {...{ account, run, busy }} />}
      {view === "request" && <RequestForm {...{ account, run, busy }} />}
      {view === "requests" && (
        <>
          <button className="btn" onClick={() => open("request")}>
            <Plus size={18} /> New request
          </button>
          {!requests.length && <p>Your sourcing requests will appear here.</p>}
          {requests.map((r) => (
            <RequestCard
              key={r.id}
              {...{ r, run, busy, checkout }}
              online={db.upi || db.paymentMode}
            />
          ))}
        </>
      )}
      {view === "history" &&
        (!account.orders.length ? (
          <p>Orders placed while signed in will appear here.</p>
        ) : (
          account.orders.map((o) => (
            <article className="shipment" key={o.ref}>
              <div className="orderHeading">
                <b>#{o.ref.slice(0, 10).toUpperCase()}</b>
                <span className="stateLabel">{labels[o.state]}</span>
              </div>
              <small>{ist(o.created)}</small>
              {["pending", "paid", "shipped"].includes(o.state) && (
                <ol className="trail">
                  {["pending", "paid", "shipped"].map((state, i) => (
                    <li
                      key={state}
                      className={
                        i <= ["pending", "paid", "shipped"].indexOf(o.state)
                          ? "reached"
                          : ""
                      }
                    >
                      {["Placed", "Paid", "Shipped"][i]}
                    </li>
                  ))}
                </ol>
              )}
              {o.lines.map((l) => (
                <p key={l.id}>
                  {l.name} · {l.size}
                </p>
              ))}
              <b>{money(o.total)}</b>
              {o.tracking && <p>Tracking · {o.tracking}</p>}
              {o.mode === "upi" && (
                <>
                  {o.state === "review" && (
                    <small>
                      We’ve received your order. Reviews typically take 4–5
                      hours.
                    </small>
                  )}
                  {o.state === "cancelled" && (
                    <small>
                      We couldn’t confirm payment. Contact support if money left
                      your account.
                    </small>
                  )}
                  <button className="link" onClick={() => track(o.ref)}>
                    {o.state === "pending"
                      ? "Resume UPI payment"
                      : "View order status"}
                  </button>
                  <Support phone={db.settings.phone} order={o.ref} />
                </>
              )}
            </article>
          ))
        ))}
    </div>
  );
}
