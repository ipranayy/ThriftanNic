import React, { useState, useEffect, useMemo } from "react";
import {
  Check,
  Copy,
  Clock3,
  Headphones,
  ArrowUpRight,
  ScanLine,
  RefreshCw,
  CircleCheck,
  PackageCheck,
  Truck,
} from "lucide-react";
import { money, ist } from "./store";
import { submitUPI, reviewCount } from "./api";
import QRCode from "./qr";

const short = (ref) => ref.slice(0, 10).toUpperCase();
const recentKey = "thrift-upi-recent";
export function recentOrders() {
  try {
    const list = JSON.parse(sessionStorage.getItem(recentKey) || "[]");
    return list
      .filter((r) => typeof r === "string" && /^[0-9a-f]{32}$/.test(r))
      .slice(0, 6);
  } catch {
    return [];
  }
}
export function rememberOrder(ref) {
  try {
    sessionStorage.setItem(
      recentKey,
      JSON.stringify(
        [ref, ...recentOrders().filter((r) => r !== ref)].slice(0, 6),
      ),
    );
  } catch {}
}
export function Support({ phone, order }) {
  const text =
    "Hi THRIFTANNIC! I need help with " +
    (order ? "order #" + short(order) + "." : "my shopping.");
  return (
    <a
      className="helpContact"
      target="_blank"
      rel="noopener noreferrer"
      href={
        phone
          ? "https://wa.me/" + phone + "?text=" + encodeURIComponent(text)
          : "https://www.instagram.com/thriftannic/"
      }
    >
      <Headphones size={17} /> Customer support <ArrowUpRight size={14} />
    </a>
  );
}
export function Recent({ open }) {
  const list = recentOrders();
  if (!list.length) return null;
  return (
    <div className="upiRecent">
      <strong>Orders in this tab</strong>
      {list.map((ref) => (
        <button className="link" key={ref} onClick={() => open(ref)}>
          #{short(ref)} · View status <ArrowUpRight size={15} />
        </button>
      ))}
    </div>
  );
}
function CopyValue({ value, label }) {
  const [msg, set] = useState("");
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => set(""), 3000);
      return () => clearTimeout(id);
    }
  }, [msg]);
  return (
    <button
      type="button"
      className="copyVpa"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("Copied");
        } catch {
          set("Select the text to copy");
        }
      }}
    >
      {msg === "Copied" ? <Check size={15} /> : <Copy size={15} />}
      {msg || label}
    </button>
  );
}
export function upiURI(id, name, total, ref) {
  return (
    "upi://pay?pa=" +
    encodeURIComponent(id) +
    "&pn=" +
    encodeURIComponent(name) +
    "&am=" +
    (total / 100).toFixed(2) +
    "&cu=INR&tn=THRIFTANNIC%20" +
    short(ref)
  );
}
function QR({ uri }) {
  const { size, path } = useMemo(() => {
    const code = new QRCode(0, 0);
    code.addData(uri);
    code.make();
    const size = code.getModuleCount() + 8;
    let path = "";
    code.modules.forEach((line, y) =>
      line.forEach((dark, x) => {
        if (dark) path += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z";
      }),
    );
    return { size, path };
  }, [uri]);
  return (
    <svg
      className="upiQR"
      role="img"
      aria-label="Scan to pay the displayed total by UPI"
      viewBox={"0 0 " + size + " " + size}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="#171413" />
    </svg>
  );
}
export function UPIPanel({
  result: r,
  now,
  phone,
  onResult,
  check,
  busy,
  error,
  leave,
}) {
  const channelKey = "thrift-upi-channel-" + r.ref;
  const [channel, setChannel] = useState(() => {
      try {
        if (r.payee?.backup && sessionStorage.getItem(channelKey) === "backup")
          return "backup";
      } catch {}
      return "primary";
    }),
    [utr, type] = useState(""),
    [sending, wait] = useState(false),
    [problem, fail] = useState("");
  function select(next) {
    setChannel(next);
    try {
      sessionStorage.setItem(channelKey, next);
    } catch {}
  }
  useEffect(() => {
    if (r.state !== "pending") {
      fail("");
      try {
        sessionStorage.removeItem(channelKey);
      } catch {}
    }
  }, [r.state]);
  const left = Math.max(0, Math.ceil((r.expires - now) / 1000));
  const due = r.state === "pending" && left > 0;
  const review = r.state === "review",
    shipped = r.state === "shipped",
    paid = r.state === "paid" || shipped;
  const ref = r.ref;
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (r.state === "pending" && !left && !clock && !sending && !busy) {
      setClock(1);
      check();
    }
  }, [left, r.state, clock, sending, busy]);
  async function send(e) {
    e.preventDefault();
    if (sending || busy || !due) return;
    wait(true);
    fail("");
    try {
      const row = await submitUPI({ ref, utr, channel });
      onResult(row);
      e.target.closest("dialog")?.scrollTo(0, 0);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const id = r.payee?.[channel];
  const uri = due ? upiURI(id, r.payee.name, r.total, ref) : "";
  const label = shipped
    ? "On the way"
    : paid
      ? "Order approved"
      : review
        ? "Order received"
        : r.state === "cancelled"
          ? "Order declined"
          : "Payment window closed";
  return (
    <div className="stack confirmation upiPanel">
      <div className="upiTicket">
        <div className="upiFolio">
          <span>ORDER · #{short(ref)}</span>
          {due ? (
            <span className="holdClock">
              <Clock3 size={14} />
              {String(Math.floor(left / 60)).padStart(2, "0")}:
              {String(left % 60).padStart(2, "0")}
            </span>
          ) : (
            <span>{money(r.total)}</span>
          )}
        </div>
        {due ? (
          <>
            <h3>Pay {money(r.total)}</h3>
            <p>
              Complete payment and submit your reference before the hold ends.
            </p>
            {r.payee.backup && (
              <div
                className="upiTabs"
                role="group"
                aria-label="Payment destination"
              >
                {["primary", "backup"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={channel === v}
                    onClick={() => select(v)}
                    disabled={sending}
                  >
                    {v === "primary" ? "Primary UPI" : "Backup UPI"}
                  </button>
                ))}
              </div>
            )}
            {channel === "backup" && (
              <small>Use this only if you haven’t paid the primary ID.</small>
            )}
            <QR uri={uri} />
            <strong>{r.payee.name}</strong>
            <span className="upiId">{id}</span>
            <div className="upiActions">
              <CopyValue key={id} value={id} label="Copy UPI ID" />
              <a href={uri}>
                Open UPI app <ArrowUpRight size={15} />
              </a>
            </div>
            <small>
              Check the recipient and amount in your app. Pay only once.
            </small>
          </>
        ) : (
          <>
            <span className="upiIcon">
              {shipped ? (
                <Truck />
              ) : paid ? (
                <PackageCheck />
              ) : review ? (
                <Clock3 />
              ) : (
                <Headphones />
              )}
            </span>
            <h3 role="status">{label}</h3>
            {review ? (
              <>
                <p>
                  We’ve received your order. We typically confirm orders within{" "}
                  <strong>4–5 hours</strong>.
                </p>
                <small>
                  Your pieces are reserved while we check. No need to pay again.
                </small>
              </>
            ) : paid ? (
              <p>
                {shipped
                  ? "Your order has shipped."
                  : "Your payment is confirmed. We’ll prepare your order for dispatch."}
              </p>
            ) : (
              <p>
                {r.state === "cancelled"
                  ? "We couldn’t verify this payment."
                  : "The reservation has ended."}{" "}
                If you paid, contact support with your order number before
                trying again.
              </p>
            )}
            {(paid || review) && (
              <ol className="upiSteps">
                {["Received", "Approved", "Shipped"].map((text, i) => (
                  <li
                    key={text}
                    className={
                      i <= (shipped ? 2 : paid ? 1 : 0) ? "complete" : ""
                    }
                  >
                    <CircleCheck size={16} />
                    {text}
                  </li>
                ))}
              </ol>
            )}
            <CopyValue value={"#" + short(ref)} label="Copy order number" />
            {review && (
              <small>
                Save your order number. Reopen your bag in this tab to check for
                updates.
              </small>
            )}
          </>
        )}
      </div>
      {due && (
        <form className="stack" onSubmit={send}>
          <label>
            UPI reference number (UTR)
            <input
              type="text"
              inputMode="numeric"
              placeholder="12 digits from your payment receipt"
              required
              autoComplete="off"
              pattern="[0-9]{12}"
              value={utr}
              onChange={(e) => type(e.target.value.replace(/[\s-]/g, ""))}
            />
          </label>
          {utr && !/^\d{1,12}$/.test(utr) && (
            <small role="alert" className="error">
              Check the reference. It must contain exactly 12 digits.
            </small>
          )}
          <small>
            Find it in your UPI app under transaction details. Never enter a PIN
            or OTP here.
          </small>
          <button
            className="btn"
            disabled={busy || sending || !/^\d{12}$/.test(utr)}
          >
            <Check size={17} />
            {sending ? "Submitting…" : "I’ve paid · Submit for review"}
          </button>
        </form>
      )}
      {(error || problem) && (
        <p className="error" role="alert">
          {error || problem} If you paid, don’t pay again.
        </p>
      )}
      {(review || error || problem || r.state === "paid") && (
        <button
          className="link"
          disabled={busy || sending}
          onClick={() => {
            fail("");
            check();
          }}
        >
          <RefreshCw size={15} /> {busy ? "Checking…" : "Check order status"}
        </button>
      )}
      <Support phone={phone} order={ref} />
      <button className="link" disabled={sending} onClick={leave}>
        Continue shopping
      </button>
    </div>
  );
}
export function ReviewBadge({ active }) {
  const [count, set] = useState(0);
  useEffect(() => {
    if (__DEMO__ || !active) return;
    let live = true;
    const update = () => {
      if (!document.hidden)
        reviewCount()
          .then(({ count }) => {
            if (live) set(count);
          })
          .catch(() => {});
    };
    update();
    const id = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener("focus", update);
    };
  }, [active]);
  return (
    <span className={count ? "needsReview" : ""}>
      {count ? count + " to review →" : "View payments & delivery →"}
    </span>
  );
}
export function Review({ order: o, busy, decide }) {
  const d = o.delivery,
    info = d?.upi;
  const decideNow = (type) => {
    const text =
      type === "approve"
        ? "Confirm you matched the bank credit of " +
          money(o.total) +
          " and reference " +
          o.utr +
          " to this order. This marks the order paid and sells the pieces."
        : "Decline order #" +
          short(o.ref) +
          " and release its hold? Check for a delayed credit first. This does not issue a refund.";
    if (confirm(text)) decide({ type, ref: o.ref, utr: o.utr });
  };
  return (
    <div className="upiReview">
      <div className="upiFolio">
        <span>PAYMENT REVIEW</span>
        <span>{money(o.total)}</span>
      </div>
      <div>
        <b className="upiNumber">{o.utr}</b>{" "}
        <CopyValue value={o.utr} label="Copy UTR" />
      </div>
      <small>
        Reported to {info?.[info.channel]} · {ist(info.submitted)}
      </small>
      <p>
        Match the amount, reference and recipient against your bank credits. A
        reference alone is not proof of payment.
      </p>
      <div className="upiDecide">
        <button
          className="btn"
          disabled={busy}
          onClick={() => decideNow("approve")}
        >
          <Check size={17} />
          Approve payment
        </button>
        <button
          className="link"
          disabled={busy}
          onClick={() => decideNow("reject")}
        >
          Reject
        </button>
      </div>
      <a
        className="link"
        target="_blank"
        rel="noreferrer"
        href={
          "https://wa.me/91" +
          d.phone +
          "?text=" +
          encodeURIComponent(
            "Hi " +
              d.name +
              ", I’m checking your THRIFTANNIC order #" +
              short(o.ref) +
              ". Could you confirm your payment reference?",
          )
        }
      >
        Contact buyer <ArrowUpRight size={15} />
      </a>
    </div>
  );
}
export function UPISettings({ value }) {
  const [data, set] = useState({
    upiName: value.upiName || "",
    upiPrimary: value.upiPrimary || "",
    upiBackup: value.upiBackup || "",
  });
  const [msg, notice] = useState("");
  async function readFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2048) throw Error();
      const { upiName, upiPrimary, upiBackup } = JSON.parse(await file.text());
      if (![upiName, upiPrimary, upiBackup].every((v) => typeof v === "string"))
        throw Error();
      set({ upiName, upiPrimary, upiBackup });
      notice("Details loaded. Verify both IDs before enabling UPI and saving.");
    } catch {
      notice("Choose the UPI settings JSON or type the details below.");
    }
  }
  return (
    <fieldset className="upiSetup stack">
      <legend>
        <ScanLine size={18} /> Direct UPI
      </legend>
      <small>
        Payees appear at checkout. Only use IDs you have checked. Existing holds
        keep their original payment details.
      </small>
      <label className="link">
        Load UPI settings file
        <input
          className="sr-only"
          type="file"
          accept=".json"
          onChange={readFile}
        />
      </label>
      {msg && <small role="status">{msg}</small>}
      {Object.entries({
        upiName: "Recipient name",
        upiPrimary: "Primary UPI ID",
        upiBackup: "Backup UPI ID (optional)",
      }).map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            name={name}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck="false"
            maxLength={name === "upiName" ? 70 : 90}
            value={data[name]}
            onChange={(e) => set({ ...data, [name]: e.target.value })}
          />
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          name="upiEnabled"
          defaultChecked={value.upiEnabled}
        />{" "}
        Enable direct UPI checkout
      </label>
      <small>
        Check Orders for new references. Verify each credit before approving.
      </small>
    </fieldset>
  );
}
