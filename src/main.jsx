import { UserRound, Heart } from "lucide-react";
import { RequestBanner, Member } from "./members";
import { customer } from "./api";
import { offerCatalog, toggle } from "./requests";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/anton/latin.css";
import "@fontsource-variable/inter/index.css";
import {
  X,
  ArrowLeft,
  Menu,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Ruler,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Expand,
  Fingerprint,
  Check,
  Plus,
  Minus,
  Star,
  MessageCircle,
  Sparkles,
  ArrowUpRight,
  Tag,
  Gem,
  Shirt,
  Store,
  Mail,
  Phone,
  Pause,
  Play,
  Trash2,
  Maximize2,
} from "lucide-react";
import { read, commit, recheck } from "./api";
import {
  money,
  percent,
  saleAnnouncement,
  retailComparison,
  price,
  code,
  status,
  quote,
  mins,
  ist,
  categories,
  department,
  departments,
  liveEvent,
  offerEnd,
  shopContact,
} from "./store";
import { Support, Recent, recentOrders } from "./upi";
import { Delivery, Confirmation, initialReference } from "./payment";
import { summary } from "./checkout";
import Seller from "./seller";
import "./style.css";
const sellerLink = __DEMO__ ? "#seller" : "/admin/";
const inSeller = () =>
  __DEMO__
    ? location.hash === "#seller"
    : /^\/admin\/?$/.test(location.pathname);
function Hanger() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 30"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <path d="M18 6a4 4 0 1 1 5 4v2L42 24q2 3-2 3H4q-4 0-2-3L23 12" />
    </svg>
  );
}
function Logo() {
  return (
    <a
      href={inSeller() ? "/" : "#"}
      aria-label="THRIFTANNIC home"
      className="logo"
    >
      <Hanger />
      THRIFTANNIC
    </a>
  );
}
function Sheet({ title, close, children, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (
          e.target === ref.current &&
          e.clientX < ref.current.getBoundingClientRect().left
        )
          close();
      }}
    >
      <div className="panelTop">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="panelBody">{children}</div>
    </dialog>
  );
}
function appTime() {
  return Date.now() + offset;
}
let offset = 0;
function App() {
  const [seller, setSeller] = useState(inSeller),
    [snap, setSnap] = useState(null),
    [now, tick] = useState(Date.now()),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const token = useRef(0);
  async function refresh() {
    const n = ++token.current;
    try {
      const result = await read(seller);
      if (token.current !== n) return;
      if (result.now) offset = result.now - Date.now();
      tick(appTime());
      setSnap(result);
      fail("");
    } catch (e) {
      if (n === token.current) fail(e.message);
    }
  }
  useEffect(() => {
    function move() {
      const dest = inSeller();
      if (dest !== seller) {
        token.current++;
        setSnap(null);
        setSeller(dest);
        window.scrollTo(0, 0);
      }
    }
    addEventListener("hashchange", move);
    return () => removeEventListener("hashchange", move);
  }, [seller]);
  useEffect(() => {
    refresh();
    const time = setInterval(() => tick(appTime()), 1000);
    const poll = setInterval(() => {
      if (!seller && !document.hidden) refresh();
    }, 60000);
    const focus = () => {
      if (!seller) refresh();
    };
    addEventListener("focus", focus);
    return () => {
      clearInterval(time);
      clearInterval(poll);
      removeEventListener("focus", focus);
    };
  }, [seller]);
  async function save(action) {
    if (busy) return false;
    wait(true);
    try {
      const atSave = token.current;
      const next = await commit(action, snap.version);
      if (atSave !== token.current) return false;
      setSnap(next);
      tick(appTime());
      return true;
    } catch (e) {
      alert(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  if (!snap)
    return (
      <main className="loading">
        <Logo />
        <p>{error || "Opening the rack…"}</p>
        {error && (
          <button className="btn" onClick={refresh}>
            Retry
          </button>
        )}
      </main>
    );
  const props = { db: snap.db, now, Logo, Sheet };
  return seller ? (
    <Seller {...props} save={save} busy={busy} refresh={refresh} />
  ) : (
    <>
      {error && (
        <div className="error">
          Couldn’t refresh stock. <button onClick={refresh}>Try again</button>
        </div>
      )}
      <Shop {...props} refresh={refresh} />
    </>
  );
}
function Ribbon({ list, now, settings, onPick, sale, openEvent }) {
  const [paused, setPaused] = useState(false);
  const chunks = [];
  if (
    sale &&
    list.some((p) => sale.ids.includes(p.id) && status(p, now) === "live")
  )
    chunks.push(
      <button key="event" className="eventTicker" onClick={openEvent}>
        <Sparkles size={15} />
        {sale.title}
        {sale.discount > 0 && " · " + sale.discount + "% off"}
        {sale.ends > 0 && " · Ends " + ist(sale.ends)}
        <ArrowUpRight size={15} />
      </button>,
    );
  for (const p of list) {
    const label = saleAnnouncement(p, now);
    if (!label) continue;
    chunks.push(
      <button key={p.id} onClick={() => onPick(p)}>
        {label}
      </button>,
    );
  }
  if (settings.banner) chunks.push(<span key="msg">{settings.banner}</span>);
  chunks.push(
    <span key="unique">
      <Shirt size={16} /> Handpicked in India
    </span>,
    <span key="one">
      <Tag size={15} /> One piece per style
    </span>,
  );
  const copies = Math.max(2, Math.ceil(7 / chunks.length));
  return (
    <div className={"ribbon " + (paused ? "paused" : "")}>
      <div className="move" style={{ "--speed": 18 + chunks.length * 4 + "s" }}>
        {[0, 1].map((i) => (
          <div key={i} className="sequence" inert={i ? true : undefined}>
            {Array.from({ length: copies }, (_, j) => (
              <div className="flex items-center" key={j}>
                {chunks}
              </div>
            ))}
          </div>
        ))}
      </div>
      <button
        aria-label={paused ? "Play announcements" : "Pause announcements"}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={13} /> : <Pause size={13} />}
      </button>
    </div>
  );
}
// Inventory IDs are permanent, even when a piece is moved to the sold archive.
function dropLabel(id) {
  return "Drop " + String(id).padStart(3, "0");
}
function DropMark({ id }) {
  return (
    <span className="dropMark">
      <Gem aria-hidden="true" size={14} />
      {dropLabel(id)}
      <Gem aria-hidden="true" size={14} />
    </span>
  );
}
function Cost({ p, now }) {
  const comparison = retailComparison(p, now);
  return (
    <span className={"cost " + (percent(p, now) ? "sale" : "")}>
      {money(price(p, now))}
      {comparison ? (
        <span className="retailLine">
          <span>
            Retail <s>{money(comparison.retail)}</s>
          </span>
          <b>{money(comparison.difference)} below retail</b>
        </span>
      ) : (
        !!percent(p, now) && <s>{money(p.price)}</s>
      )}
    </span>
  );
}
function Deadline({ p, now }) {
  if (status(p, now) !== "live") return null;
  const end = percent(p, now) ? offerEnd(p, now) : 0;
  const listing = p.listUntil && (!end || p.listUntil <= end);
  const until = listing ? p.listUntil : end;
  if (!until || until <= now) return null;
  const t = Math.ceil((until - now) / 1000);
  const clock = [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <time
      className="deadline"
      title={ist(until)}
      dateTime={new Date(until).toISOString()}
    >
      {listing ? "Listing" : "Offer"} ends in{" "}
      {t >= 86400 ? Math.floor(t / 86400) + "d " : ""}
      {clock}
    </time>
  );
}
const Customers = React.memo(function Customers({ stories = [] }) {
  const track = useRef(null);
  const [view, setView] = useState(null);
  const [overflow, setOverflow] = useState(false);
  const total = stories.length;
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const measure = () => setOverflow(row.scrollWidth > row.clientWidth + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [total]);
  if (!total) return null;
  function slide(direction) {
    const row = track.current;
    if (row.children.length < 2) return;
    const stride = row.children[1].offsetLeft - row.children[0].offsetLeft;
    const max = row.scrollWidth - row.clientWidth;
    const left = row.scrollLeft;
    const next =
      direction > 0 && left >= max - 2
        ? 0
        : direction < 0 && left <= 2
          ? max
          : (Math.round(left / stride) + direction) * stride;
    row.scrollTo({ left: next });
  }
  return (
    <section
      className="journal customers"
      aria-label="Our customers"
      aria-roledescription="carousel"
    >
      <header>
        <div>
          <small>Worn by you</small>
          <h2>Our customers</h2>
        </div>
        {overflow && (
          <div className="reviewNav">
            <button
              aria-label="Previous review"
              aria-controls="customer-stories"
              onClick={() => slide(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              aria-label="Next review"
              aria-controls="customer-stories"
              onClick={() => slide(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </header>
      <div
        className="stories"
        id="customer-stories"
        ref={track}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const cards = Array.from(track.current.children);
          const next =
            (cards.indexOf(e.target) +
              (e.key === "ArrowLeft" ? -1 : 1) +
              cards.length) %
            cards.length;
          cards[next].focus({ preventScroll: true });
          cards[next].scrollIntoView({ block: "nearest", inline: "nearest" });
        }}
      >
        {stories.map((x, i) => (
          <button
            key={x.photo + i}
            type="button"
            className="storySlide"
            aria-haspopup="dialog"
            aria-label={
              "Read review by " + x.name + ", " + (i + 1) + " of " + total
            }
            onClick={() => setView(x)}
          >
            <span className="storyPhoto">
              <img loading="lazy" decoding="async" src={x.photo} alt="" />
            </span>
            <span className="storyCopy">
              <span className="quoteText">“{x.review}”</span>
              <b>{x.name}</b>
              <span className="storyOpen">
                View story <ArrowUpRight size={14} />
              </span>
            </span>
          </button>
        ))}
      </div>
      {view && (
        <Sheet title="Customer story" close={() => setView(null)}>
          <figure className="fullStory">
            <img src={view.photo} alt={"Customer style · " + view.name} />
            <figcaption>
              <blockquote>“{view.review}”</blockquote>
              <b>— {view.name}</b>
            </figcaption>
          </figure>
        </Sheet>
      )}
    </section>
  );
});
// Each card and heading plays once. No scroll listeners or per-frame state changes.
function useEntrance() {
  const observer = useRef(null);
  return React.useCallback((node) => {
    if (
      !node ||
      !window.IntersectionObserver ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    observer.current ??= new IntersectionObserver((entries, watcher) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        watcher.unobserve(entry.target);
        entry.target.classList.add("inView");
      }
    });
    const watcher = observer.current;
    watcher.observe(node);
    return () => watcher.unobserve(node);
  }, []);
}
function ArchiveTitle({ entrance }) {
  return (
    <div className="archiveBand" ref={entrance}>
      <small>
        <Gem size={14} />
        Sold archive
        <Gem size={14} />
      </small>
      <h2>
        Found a new <em>home</em>
      </h2>
    </div>
  );
}
// Match the two-column layout. Only the current page mounts its product images.
const phoneLayout = "(max-width: 780px)";
const perPage = 8;
function useMobileGrid() {
  const [mobile, setMobile] = useState(() => matchMedia(phoneLayout).matches);
  useEffect(() => {
    const screen = matchMedia(phoneLayout);
    const sync = () => setMobile(screen.matches);
    sync();
    screen.addEventListener("change", sync);
    return () => screen.removeEventListener("change", sync);
  }, []);
  return mobile;
}

function PageLinks({ page, count, change }) {
  const start = Math.max(1, Math.min(page - 1, count - 2));
  return (
    <nav className="pageLinks" aria-label="Product pages">
      <button
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft size={19} />
      </button>
      {Array.from({ length: Math.min(3, count) }, (_, i) => start + i).map(
        (n) => (
          <button
            key={n}
            aria-label={`Page ${n}`}
            aria-current={n === page ? "page" : undefined}
            onClick={() => change(n)}
          >
            {n}
          </button>
        ),
      )}
      <button
        aria-label="Next page"
        disabled={page === count}
        onClick={() => change(page + 1)}
      >
        <ChevronRight size={19} />
      </button>
    </nav>
  );
}

const fitGuides = {
  Tops: {
    outline:
      "M90 22 56 34 18 88 49 108 69 79V161H171V79L191 108 222 88 184 34 150 22Q120 49 90 22Z",
    seams:
      "M90 22Q120 68 150 22M56 34L69 79M184 34L171 79M69 154H171M24 80L54 100M216 80L186 100",
    marks: [
      [69, 88, 171, 88, 120, 88],
      [150, 22, 150, 161, 150, 125],
    ],
    steps: [
      [
        "Chest",
        "Measure from armpit to armpit. Double the width for the full chest.",
      ],
      [
        "Length",
        "Start at the shoulder beside the collar and measure straight down to the hem.",
      ],
    ],
    example: "A jacket measuring 21″ across has a 42″ chest (about 107 cm).",
  },
  Bottoms: {
    outline: "M74 17H166L182 165H134L120 78 106 165H58Z",
    seams:
      "M73 30H167M120 30V69Q132 69 132 55V30M95 30Q94 50 70 54M145 30Q146 50 170 54M59 157H107M133 157H181",
    marks: [
      [74, 23, 166, 23, 120, 23],
      [120, 78, 134, 165, 127, 121],
      [74, 17, 58, 165, 65, 100],
    ],
    steps: [
      [
        "Waist",
        "Fasten the waistband. Measure straight across without stretching, then double it.",
      ],
      ["Inseam", "Measure the inside leg from the crotch seam to the hem."],
      [
        "Length",
        "Follow the outside seam from the top of the waistband to the hem.",
      ],
    ],
    example: "A 16″ flat waistband gives a 32″ waist (about 81 cm).",
  },
  Caps: {
    outline: "M41 110Q43 29 120 29Q197 29 199 110L179 137Q120 173 61 137Z",
    seams:
      "M41 110Q120 92 199 110M120 29Q84 42 80 103M120 29Q156 42 160 103M50 121Q120 106 190 121M114 28Q120 21 126 28",
    marks: [[41, 104, 199, 104, 120, 104]],
    steps: [
      [
        "Head circumference",
        "Wrap a soft tape around your head just above your ears and eyebrows. Keep it level and comfortably snug.",
      ],
    ],
    example:
      "Check that your measurement falls within the cap’s adjustable range. Ask us if the range is missing.",
  },
};
function SizeGuide({ piece }) {
  const name = piece?.name || "";
  const [kind, choose] = useState(() =>
    /\b(caps?|hats?|beanies?)\b/i.test(name)
      ? "Caps"
      : piece?.category === "Bottoms" ||
          /\b(jeans|shorts|jorts|pants|trousers|cargos|skirts?)\b/i.test(name)
        ? "Bottoms"
        : "Tops",
  );
  const guide = fitGuides[kind];
  return (
    <div className="fitGuide">
      {piece && (
        <div className="fitListing">
          <small>
            {dropLabel(piece.id)} · Size {piece.size}
          </small>
          <h3>{piece.name}</h3>
          <p>
            {piece.measure ||
              "Ask us for this piece’s measurements before ordering."}
          </p>
        </div>
      )}
      <p>
        Vintage labels vary.{" "}
        {kind === "Caps"
          ? "Compare your head measurement with the fit range."
          : "Lay a similar piece you love flat, smooth out the folds and compare its measurements with the listing."}
      </p>
      <div className="fitSwitch" role="group" aria-label="What to measure">
        {Object.keys(fitGuides).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => choose(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <figure>
          <svg
            viewBox="0 0 240 185"
            aria-hidden="true"
            fill="none"
            strokeLinejoin="round"
          >
            <path d={guide.outline} fill="var(--paper)" stroke="var(--ink)" />
            <path d={guide.seams} stroke="var(--brass)" strokeDasharray="3 2" />
            {guide.marks.map(([x1, y1, x2, y2, x, y], i) => (
              <g key={i} fill="var(--wine)">
                {kind === "Caps" ? (
                  <ellipse
                    cx="120"
                    cy="104"
                    rx="85"
                    ry="11"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="5 3"
                  />
                ) : (
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" />
                )}
                <circle cx={x1} cy={y1} r="3" />
                <circle cx={x2} cy={y2} r="3" />
                <circle cx={x} cy={y} r="10" />
                <text
                  x={x}
                  y={y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="650"
                  fill="white"
                >
                  {"ABC"[i]}
                </text>
              </g>
            ))}
          </svg>
        </figure>
        <ol>
          {guide.steps.map(([label, text], i) => (
            <li key={label}>
              <span>{"ABC"[i]}</span>
              <div>
                <b>{label}</b>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="fitNote">{guide.example}</p>
      </div>
      <small>1 inch (″) = 2.54 cm</small>
    </div>
  );
}

const instagram = "https://www.instagram.com/thriftannic/";
function SocialIcon({ network }) {
  const glyph = {
    instagram: (
      <g fill="none" stroke="currentColor">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.25" />
        <circle cx="17.4" cy="6.7" r="1.15" fill="currentColor" stroke="none" />
      </g>
    ),
    facebook: (
      <path d="M14.4 22v-9h3.1l.5-3.5h-3.6V7.3c0-1 .3-1.8 1.8-1.8h2V2.3c-.4-.1-1.5-.3-3-.3-3.2 0-5.1 1.9-5.1 5.3v2.2H7V13h3.1v9Z" />
    ),
    whatsapp: (
      <>
        <path
          fill="none"
          stroke="currentColor"
          d="M4.1 16.8A9.1 9.1 0 1 1 7.5 20L2.8 21.3Z"
        />
        <path d="M8 7.4Q9 6.7 9.6 7.4L10.8 10 9.7 11.4Q10.7 13.4 13.2 14.5L14.5 13.1 17.2 14.5Q17.4 17.5 14 17Q8 15.3 7 10 6.9 8.4 8 7.4Z" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      {glyph[network]}
    </svg>
  );
}
function ContactLinks({ settings }) {
  const phone = settings.contactPhone || shopContact.contactPhone;
  const email = settings.contactEmail || shopContact.contactEmail;
  return (
    <div className="shopContacts">
      <a href={"mailto:" + email}>
        <Mail size={17} aria-hidden="true" />
        {email}
      </a>
      <a href={"tel:+" + phone}>
        <Phone size={17} aria-hidden="true" />+
        {phone.replace(/^91(\d{5})(\d{5})$/, "91 $1 $2")}
      </a>
      <a
        href={"https://wa.me/" + phone}
        target="_blank"
        rel="noopener noreferrer"
      >
        <SocialIcon network="whatsapp" /> Chat on WhatsApp
      </a>
    </div>
  );
}

const policyTitles = {
  shipping: "Shipping & delivery",
  returns: "Returns & cancellations",
  terms: "Terms of service",
  privacy: "Privacy policy",
};
function StorePolicy({ name, settings }) {
  const defaults = {
    shipping:
      "Delivery is available across India. Check your bag for shipping charges. If you need a delivery quote or an estimated arrival date, contact us with your PIN code and the Drop number.",
    returns:
      "Check the piece’s measurements and condition before ordering. For a return or cancellation, contact us with your order number and the reason. If the item arrived damaged, include a photo so we can review it.",
    privacy:
      "We use order details for payments and delivery. The shop keeps saved addresses until you remove them. Request photos are shared with the seller for sourcing. Use the store’s contact details to ask about removal.",
    terms:
      "Each piece is one of a kind. Please check the photos, measurements and condition before placing an order. Adding an item to your bag doesn’t reserve it.\n\nReview your delivery details and total before paying. For direct UPI orders, the seller checks the payment before confirming the order. If you’ve paid and are waiting for confirmation, contact us before paying again.",
  };
  return <p className="policyCopy">{settings[name] || defaults[name]}</p>;
}

function Shop({ db, now, refresh, Logo, Sheet }) {
  const { settings } = db;
  const items = db.items.filter((p) => status(p, now) !== "draft");
  const entrance = useEntrance();
  const sold = items
    .filter((p) => p.state === "sold")
    .sort((a, b) => (b.soldAt || 0) - (a.soldAt || 0))
    .slice(0, 4);
  const [account, member] = useState(null),
    [working, wait] = useState(false),
    [message, notice] = useState(""),
    [custom, selectOffer] = useState(null);
  const panels = {
    account: "My profile",
    wishlist: "Favourites",
    history: "My orders",
    requests: "My requests",
    request: "Custom request",
  };
  const sale = liveEvent(db, now);
  const [dept, chooseDept] = useState("");
  const matchesDepartment = (p) =>
    !dept || department(p) === dept || department(p) === "Unisex";
  const [eventPage, setEventPage] = useState(location.hash === "#event");
  const onEvent = !!(eventPage && sale);
  const [localFavs, setLocalFavs] = useState(() => {
    try {
      const ids = JSON.parse(localStorage.getItem("thrift-favourites"));
      if (Array.isArray(ids))
        return [
          ...new Set(ids.filter((x) => Number.isSafeInteger(x) && x > 0)),
        ].slice(0, 100);
    } catch {}
    return [];
  });
  const saved = account?.wishlist ?? localFavs;
  function storeFavs(ids) {
    setLocalFavs(ids);
    try {
      localStorage.setItem("thrift-favourites", JSON.stringify(ids));
    } catch {
      notice(
        "Storage is unavailable. Favourites will last until you leave this page.",
      );
    }
  }
  function favourite(id) {
    if (account) return run({ type: "wish", id });
    try {
      storeFavs(toggle(localFavs, id));
    } catch (e) {
      alert(e.message);
    }
  }
  const actionId = useRef(0);
  async function run(a) {
    const n = ++actionId.current;
    wait(true);
    notice("");
    try {
      const data = await customer(a);
      if (n !== actionId.current) return false;
      member(data);
      if (a?.type === "login" && localFavs.length && panel === "account")
        show("wishlist");
      if (a?.type === "create") {
        show("requests");
        notice("Request sent. You can check the seller’s response here.");
      }
      if (a?.type === "profile") notice("Profile saved.");
      return true;
    } catch (e) {
      if (n === actionId.current) notice(e.message);
      return false;
    } finally {
      if (n === actionId.current) wait(false);
    }
  }
  useEffect(() => {
    const dest = location.hash.slice(1);
    if (["request", "account", "login-error"].includes(dest)) {
      history.replaceState(null, "", location.pathname + location.search);
      show(dest === "request" ? "request" : "account");
    }
    run().then(() => {
      if (dest === "login-error") notice("Sign-in didn’t finish. Try again.");
    });
  }, []);
  const openMember = (view) => {
    show(view);
    run();
  };
  const requestPiece = () => openMember("request");
  const [result, confirmOrder] = useState(() => ({ ref: initialReference() }));
  const [panel, show] = useState(result.ref ? "confirmation" : ""),
    [itemId, pick] = useState(null),
    [category, cat] = useState(""),
    [size, setSize] = useState(""),
    [query, search] = useState(""),
    [sort, order] = useState("new"),
    [available, only] = useState(false),
    [feature, highlight] = useState(false);
  const [bag, setBag] = useState(() => {
    try {
      const ids = JSON.parse(localStorage.getItem("thrift-bag") || "[]");
      return Array.isArray(ids)
        ? [...new Set(ids.filter(Number.isSafeInteger))].slice(0, 20)
        : [];
    } catch {
      return [];
    }
  });
  const close = () => {
    show("");
    selectOffer(null);
  };
  function update(ids) {
    setBag(ids);
    try {
      localStorage.setItem("thrift-bag", JSON.stringify(ids));
    } catch {}
  }
  function track(ref) {
    confirmOrder({ ref });
    show("confirmation");
  }
  function finish(r) {
    run();
    selectOffer(null);
    if (["review", "paid", "shipped"].includes(r.state))
      update(bag.filter((id) => !r.ids.includes(id)));
    refresh();
  }
  useEffect(() => {
    function resume(e) {
      if (e.persisted && initialReference()) {
        confirmOrder({ ref: initialReference() });
        show("confirmation");
        refresh();
      }
    }
    addEventListener("pageshow", resume);
    return () => removeEventListener("pageshow", resume);
  }, []);
  const go = (p) => {
    pick(p.id);
    show("detail");
  };
  const product = items.find((p) => p.id === itemId);
  const idx = useRef();
  const mobile = useMobileGrid();
  const [requestedPage, setPage] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);
  // Move once, after React has replaced the grid and removed any open filter sheet.
  const [jump, jumpToGrid] = React.useReducer((n) => n + 1, 0);
  React.useLayoutEffect(() => {
    if (!jump) return;
    idx.current?.focus({ preventScroll: true });
    idx.current?.scrollIntoView({
      block: "start",
      behavior:
        matchMedia(phoneLayout).matches ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
    });
  }, [jump]);
  function turnPage(n) {
    setPage(n);
    jumpToGrid();
  }
  function browse(c = "", star = false, audience = "", event = false) {
    setPage(1);
    chooseDept(audience);
    setEventPage(event);
    if (event || location.hash === "#event")
      history.replaceState(
        null,
        "",
        location.pathname + location.search + (event ? "#event" : ""),
      );
    cat(c);
    search("");
    setSize("");
    only(false);
    order("new");
    highlight(star);
    close();
    if (event) {
      window.scrollTo(0, 0);
      return;
    }
    jumpToGrid();
  }
  function openEvent() {
    browse("", false, "", true);
  }
  useEffect(() => {
    function follow() {
      if (location.hash === "#event") openEvent();
      else if (!location.hash) {
        setPage(1);
        setEventPage(false);
        chooseDept("");
        cat("");
        highlight(false);
        only(false);
        setSize("");
        search("");
        order("new");
      }
    }
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);
  const archive = category === "Archive";
  const choices = categories.filter((c) =>
    items.some((p) => p.category === c && p.state === "live"),
  );
  const sizes = [
    ...new Set(
      items
        .filter((p) => p.state === "live")
        .flatMap((p) => p.size.split(/[–\-/]/).map((s) => s.trim())),
    ),
  ];
  const term = query.toLowerCase().trim();
  const dropQuery = /^drop\s*#?\s*(\d+)$/.exec(term);
  const filtered = items.filter((p) => {
    const s = status(p, now);
    return (
      (archive
        ? s === "sold"
        : s !== "sold" && (!category || p.category === category)) &&
      matchesDepartment(p) &&
      (!onEvent || sale.ids.includes(p.id)) &&
      (!feature || (p.featured && s === "live")) &&
      (!size ||
        p.size
          .split(/[–\-/]/)
          .map((x) => x.trim())
          .includes(size)) &&
      (!available || s === "live") &&
      (dropQuery
        ? p.id === Number(dropQuery[1])
        : [p.name, p.size, p.category, department(p), p.fit, code(p.id)]
            .join(" ")
            .toLowerCase()
            .includes(term))
    );
  });
  filtered.sort((a, b) =>
    archive
      ? (b.soldAt || 0) - (a.soldAt || 0)
      : sort === "new"
        ? Number(b.featured && status(b, now) === "live") -
            Number(a.featured && status(a, now) === "live") ||
          b.created - a.created
        : (price(a, now) - price(b, now)) * (sort === "asc" ? 1 : -1),
  );
  const pageCount = mobile
    ? Math.max(1, Math.ceil(filtered.length / perPage))
    : 1;
  const page = Math.min(requestedPage, pageCount);
  const visibleItems = mobile
    ? filtered.slice((page - 1) * perPage, page * perPage)
    : filtered;
  useEffect(() => {
    if (requestedPage !== page) setPage(page);
  }, [requestedPage, page]);
  function add(product) {
    if (!product || status(product, appTime()) !== "live") return;
    if (!bag.includes(product.id)) {
      if (bag.length >= 20)
        return alert("Please enquire about up to 20 pieces at once.");
      update([...bag, product.id]);
    }
    show("bag");
  }
  function pieceCard(p, i) {
    const state = status(p, now);
    const isSold = state === "sold";
    return (
      <div
        key={p.id}
        ref={mobile ? null : entrance}
        className={isSold ? "pieceWrap soldPiece" : "pieceWrap"}
      >
        <button
          className="card"
          onClick={() => go(p)}
          aria-label={
            (isSold ? "View sold piece " : "View ") +
            p.name +
            ", " +
            dropLabel(p.id)
          }
        >
          <div className="photo">
            <img
              loading={i < 4 && (!isSold || archive) ? "eager" : "lazy"}
              src={p.photos[0]}
              alt={p.name}
            />
            {isSold ? (
              <span className="soldSeal">Sold out</span>
            ) : state !== "live" ? (
              <b className="stock">On hold</b>
            ) : (
              !retailComparison(p, now) &&
              !!percent(p, now) && (
                <b className="saleTag">
                  {percent(p, now)}%<br />
                  OFF
                </b>
              )
            )}
            {!onEvent && sale?.ids.includes(p.id) && state === "live" ? (
              <span className="featured festivalFlag">
                <Sparkles size={13} />
                {sale.title}
              </span>
            ) : (
              p.featured &&
              state === "live" && (
                <span className="featured">
                  <Star size={13} fill="currentColor" /> Featured
                </span>
              )
            )}
          </div>
          <div className="name">
            <strong>{p.name}</strong>
            {isSold && <ArrowUpRight size={18} aria-hidden="true" />}
          </div>
          <p>
            {[department(p), p.size, p.fit || "One of one"]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <Deadline p={p} now={now} />
        </button>
        {!isSold && (
          <div className="pieceActions">
            <div className="priceLabel">
              <Tag size={16} aria-hidden="true" />
              <Cost p={p} now={now} />
            </div>
            {state === "live" && (
              <button type="button" className="quickBag" onClick={() => add(p)}>
                {bag.includes(p.id) ? "View bag" : "Add to bag"}
              </button>
            )}
          </div>
        )}
        <DropMark id={p.id} />
        {!isSold && (
          <button
            className="heartBtn"
            aria-label={
              (saved.includes(p.id)
                ? "Remove from favourites · "
                : "Add to favourites · ") + p.name
            }
            aria-pressed={saved.includes(p.id)}
            disabled={working}
            onClick={() => favourite(p.id)}
          >
            <Heart
              size={18}
              fill={saved.includes(p.id) ? "currentColor" : "none"}
            />
          </button>
        )}
      </div>
    );
  }
  const nav = (
    <>
      <button
        aria-pressed={!dept && !onEvent && !archive && !feature && !category}
        onClick={() => browse()}
      >
        Shop all
      </button>
      {departments.map((d) => (
        <button
          key={d}
          aria-pressed={dept === d && !onEvent}
          onClick={() => browse("", false, d)}
        >
          {d}
        </button>
      ))}
      {sale && (
        <button
          className="eventLink"
          aria-pressed={onEvent}
          onClick={openEvent}
        >
          <Sparkles size={16} />
          <b>{sale.title}</b>
        </button>
      )}
    </>
  );
  const favourites = () => {
    notice("");
    show("wishlist");
  };
  return (
    <>
      <Ribbon
        list={items}
        now={now}
        settings={settings}
        onPick={go}
        sale={sale}
        openEvent={openEvent}
      />
      <header className="navBar">
        <button
          className="mobile"
          aria-label="Menu"
          onClick={() => show("menu")}
        >
          <Menu />
        </button>
        <Logo />
        <nav aria-label="Shop departments">{nav}</nav>
        <div className="tools">
          <button
            aria-label={"Favourites (" + saved.length + ")"}
            className="faveTool"
            onClick={favourites}
          >
            <Heart fill={saved.length ? "currentColor" : "none"} />
            {!!saved.length && <sup>{saved.length}</sup>}
          </button>
          <button aria-label="My account" onClick={() => openMember("account")}>
            <UserRound />
          </button>
          <button aria-label="Search" onClick={() => show("search")}>
            <Search />
          </button>
          <button
            aria-label={"Bag (" + bag.length + ")"}
            onClick={() => show("bag")}
          >
            <ShoppingBag />
            <span>Bag ({bag.length})</span>
            {bag.length > 0 && <sup>{bag.length}</sup>}
          </button>
        </div>
      </header>
      <nav className="phoneDepartments" aria-label="Shop departments">
        {nav}
      </nav>
      <main>
        {onEvent ? (
          <section
            className={"specialHero" + (!sale.photo ? " noArtwork" : "")}
          >
            <div>
              <button onClick={() => browse()}>
                <ArrowLeft size={17} />
                Shop all
              </button>
              <p>
                <Sparkles size={18} /> THE EVENT EDIT
              </p>
              <h1>{sale.title}</h1>
              {!!sale.discount && <strong>{sale.discount}% OFF</strong>}
              {!!sale.ends && <small>Ends {ist(sale.ends)}</small>}
            </div>
            {sale.photo && (
              <img
                fetchPriority="high"
                src={sale.photo}
                alt={sale.title + " artwork"}
              />
            )}
          </section>
        ) : (
          <section className="hero">
            <img
              className="campaign"
              fetchPriority="high"
              src={settings.hero || "/campaign.webp"}
              alt="Denim and utility outerwear"
            />
            <div>
              <p className="kicker">Handpicked thrift</p>
              <h1>
                You are
                <br />
                <em>
                  the fit.
                  <svg
                    className="signature"
                    viewBox="0 0 290 21"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      pathLength="1"
                      d="M3 17 Q119 0 280 5 Q297 6 271 8 Q213 11 159 18"
                    />
                  </svg>
                </em>
              </h1>
              <button className="btn" onClick={() => browse()}>
                Shop now <ArrowUpRight size={18} />
              </button>
              {sale && (
                <button className="coverEvent" onClick={openEvent}>
                  <span>Live event</span>
                  {sale.title}
                  {sale.discount > 0 ? " · " + sale.discount + "% off" : ""}
                  <ArrowUpRight size={18} />
                </button>
              )}
            </div>
          </section>
        )}
        {!onEvent && sale && (
          <button className="eventSpread" onClick={openEvent}>
            {sale.photo && <img loading="lazy" src={sale.photo} alt="" />}
            <span>
              <small>
                Event collection {sale.ends > 0 && " / Ends " + ist(sale.ends)}
              </small>
              <b>{sale.title}</b>
              {sale.discount > 0 && (
                <em>{sale.discount}% off selected pieces</em>
              )}
            </span>
            <strong>
              Shop event <ArrowUpRight size={20} />
            </strong>
          </button>
        )}
        <div
          className="catalogue"
          ref={idx}
          tabIndex={-1}
          role="region"
          aria-label={
            pageCount > 1
              ? `Products, page ${page} of ${pageCount}`
              : "Products"
          }
        >
          {archive && (
            <div className="archiveIntro">
              <button onClick={() => browse()}>
                <ArrowLeft size={17} /> Back to available pieces
              </button>
              <ArchiveTitle entrance={entrance} />
            </div>
          )}
          {!archive && (
            <div className="shopBar" ref={entrance}>
              <h2>
                <Gem aria-hidden="true" size={18} />
                <span>
                  {feature
                    ? "Featured picks"
                    : query
                      ? "Results"
                      : onEvent
                        ? "Event pieces"
                        : dept || category || "New arrivals"}
                </span>
                <Gem aria-hidden="true" size={18} />
              </h2>
            </div>
          )}
          {!archive && (
            <div className="browseRow">
              <div className="typeRail">
                <button
                  className={!category && !feature ? "chosen" : ""}
                  onClick={() => {
                    setPage(1);
                    cat("");
                    highlight(false);
                  }}
                >
                  All pieces
                </button>
                {items.some(
                  (p) =>
                    p.featured &&
                    status(p, now) === "live" &&
                    matchesDepartment(p) &&
                    (!onEvent || sale.ids.includes(p.id)),
                ) && (
                  <button
                    className={feature ? "chosen" : ""}
                    onClick={() => {
                      setPage(1);
                      cat("");
                      highlight(!feature);
                    }}
                  >
                    <Star size={14} fill="currentColor" />
                    Featured
                  </button>
                )}
                {choices
                  .filter((c) =>
                    items.some(
                      (p) =>
                        p.state === "live" &&
                        p.category === c &&
                        matchesDepartment(p) &&
                        (!onEvent || sale.ids.includes(p.id)),
                    ),
                  )
                  .map((c) => (
                    <button
                      key={c}
                      className={category === c ? "chosen" : ""}
                      onClick={() => {
                        setPage(1);
                        highlight(false);
                        cat(c);
                      }}
                    >
                      {c}
                    </button>
                  ))}
              </div>{" "}
              <div className="tools">
                <button
                  className="fitLink"
                  onClick={() => setGuideOpen(true)}
                  aria-haspopup="dialog"
                >
                  <Ruler size={17} aria-hidden="true" /> Size guide
                </button>
                <button onClick={() => show("filter")}>
                  <SlidersHorizontal size={18} /> Filter
                </button>
                <label className="sort">
                  {sort === "new"
                    ? "Sort by"
                    : sort === "asc"
                      ? "Low first"
                      : "High first"}{" "}
                  <ChevronDown size={17} />
                  <select
                    aria-label="Sort by"
                    value={sort}
                    onChange={(e) => {
                      setPage(1);
                      order(e.target.value);
                    }}
                  >
                    <option value="new">Featured & newest</option>
                    <option value="asc">Price low to high</option>
                    <option value="desc">Price high to low</option>
                  </select>
                </label>
              </div>
            </div>
          )}
          {!!(dept || query || size || available || category || feature) && (
            <div className="chips">
              <span>
                {filtered.length} pieces {query && "matching “" + query + "”"}{" "}
                {dept && " · " + dept} {size && " · " + size}{" "}
                {available && " · Available"}
              </span>
              <button onClick={() => (onEvent ? openEvent() : browse())}>
                Clear all <X size={15} />
              </button>
            </div>
          )}
          {pageCount > 1 && (
            <p className="pageStatus" role="status">
              Page {page} of {pageCount} · {(page - 1) * perPage + 1}–
              {Math.min(page * perPage, filtered.length)} of {filtered.length}{" "}
              pieces
            </p>
          )}
          <div className="products">{visibleItems.map(pieceCard)}</div>
          {pageCount > 1 && (
            <PageLinks page={page} count={pageCount} change={turnPage} />
          )}
          {!filtered.length && (
            <div className="empty">
              {items.length
                ? "No pieces match those filters."
                : "The next pieces are being prepared."}
              {items.length > 0 && (
                <button onClick={() => browse()}>See all pieces</button>
              )}
            </div>
          )}
          {!archive && !onEvent && page === pageCount && (
            <RequestBanner open={requestPiece} />
          )}
        </div>
        {!archive && !onEvent && sold.length > 0 && (
          <section className="soldJournal">
            <ArchiveTitle entrance={entrance} />
            <div className="soldStrip">{sold.map(pieceCard)}</div>
            <button className="archiveLink" onClick={() => browse("Archive")}>
              View archive <ArrowUpRight size={17} />
            </button>
          </section>
        )}
        <Customers stories={db.stories} />
      </main>
      <footer className="shopFooter">
        <div className="footerColumns">
          <div className="footerBrand">
            <Logo />
            <p>You are the fit.</p>
            <div className="shopSocials">
              <a
                href={instagram}
                aria-label="Instagram"
                title="Instagram"
                target="_blank"
                rel="noopener noreferrer"
              >
                <SocialIcon network="instagram" />
              </a>
              {settings.facebook ? (
                <a
                  href={settings.facebook}
                  aria-label="Facebook"
                  title="Facebook"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <SocialIcon network="facebook" />
                </a>
              ) : (
                <span role="img" aria-label="Facebook" className="facebookMark">
                  <SocialIcon network="facebook" />
                </span>
              )}
              <a
                href={
                  "https://wa.me/" +
                  (settings.contactPhone || shopContact.contactPhone)
                }
                aria-label="WhatsApp"
                title="WhatsApp"
                target="_blank"
                rel="noopener noreferrer"
              >
                <SocialIcon network="whatsapp" />
              </a>
            </div>
          </div>
          <nav aria-label="Shop">
            <h3>Shop</h3>
            <button onClick={() => browse()}>Shop all</button>
            <button onClick={favourites}>Favourites</button>
            <button onClick={() => browse("Archive")}>Sold archive</button>
            <button onClick={requestPiece}>Request a piece</button>
          </nav>
          <nav aria-label="Customer care">
            <h3>Customer care</h3>
            <button onClick={() => setGuideOpen(true)}>Size guide</button>
            <button onClick={() => show("shipping")}>
              {policyTitles.shipping}
            </button>
            <button onClick={() => show("returns")}>
              {policyTitles.returns}
            </button>
            <button onClick={() => show("help")}>How to order</button>
            {!__DEMO__ && recentOrders().length > 0 && (
              <button onClick={() => show("bag")}>Track order</button>
            )}
          </nav>
          <div className="footerContact">
            <h3>Get in touch</h3>
            <ContactLinks settings={settings} />
          </div>
        </div>
        <div className="footerBase">
          <small>© {new Date().getFullYear()} THRIFTANNIC</small>
          <button onClick={() => show("terms")}>{policyTitles.terms}</button>
          <button onClick={() => show("privacy")}>
            {policyTitles.privacy}
          </button>
          <a href={sellerLink}>
            <Store size={15} aria-hidden="true" /> Seller dashboard
          </a>
        </div>
      </footer>
      {panel && (
        <Sheet
          key={panel}
          title={
            {
              ...panels,
              ...policyTitles,
              delivery: account ? "Delivery" : "Guest checkout",
              confirmation: "Order status",
              menu: "Menu",
              search: "Search",
              filter: "Filters",
              help: "Shopping guide",
              bag: "Your bag (" + bag.length + ")",
              detail: "Piece details",
            }[panel]
          }
          close={close}
          wide={panel === "detail"}
        >
          {panel === "wishlist" && (
            <div className="stack favourites">
              {!account ? (
                !__DEMO__ && !db.google ? (
                  <small>Saved in this browser on this device.</small>
                ) : (
                  <small>
                    Saved on this device.{" "}
                    <button
                      className="link"
                      onClick={() => openMember("account")}
                    >
                      Sign in
                    </button>{" "}
                    to keep them with your profile.
                  </small>
                )
              ) : (
                !!localFavs.length && (
                  <button
                    className="link"
                    disabled={working}
                    onClick={async () => {
                      if (await run({ type: "mergeWishes", ids: localFavs }))
                        storeFavs([]);
                    }}
                  >
                    Add {localFavs.length} device favourites to this account
                  </button>
                )
              )}
              {message && (
                <p role="alert" className="wine">
                  {message}
                </p>
              )}
              {!saved.length && (
                <div className="empty">
                  <Heart size={38} className="wine" />
                  <h3>No favourites yet</h3>
                  <p>Tap the heart on any piece to keep it here.</p>
                </div>
              )}
              {saved.map((id) => {
                const p = items.find((x) => x.id === id);
                return (
                  <div className="favRow" key={id}>
                    <button disabled={!p} onClick={() => go(p)}>
                      {p ? (
                        <>
                          <img alt="" src={p.photos[0]} />
                          <span>
                            <b>{p.name}</b>
                            <small>
                              {dropLabel(p.id)} · {department(p)} · {p.size}
                            </small>
                            {status(p, now) === "live" ? (
                              <Cost p={p} now={now} />
                            ) : (
                              <small>
                                {status(p, now) === "sold" ? "Sold" : "On hold"}
                              </small>
                            )}
                          </span>
                        </>
                      ) : (
                        "No longer listed"
                      )}
                    </button>
                    <button
                      disabled={working}
                      onClick={() => favourite(id)}
                      aria-label={
                        "Remove " + (p?.name || code(id)) + " from favourites"
                      }
                    >
                      <Heart fill="currentColor" size={20} />
                    </button>
                  </div>
                );
              })}
              <button className="btn" onClick={close}>
                Continue shopping
              </button>
            </div>
          )}
          {panel !== "wishlist" && panels[panel] && (
            <Member
              account={account}
              db={db}
              run={run}
              view={panel}
              track={track}
              open={openMember}
              busy={working}
              error={message}
              checkout={(r) => {
                selectOffer(r);
                show("delivery");
              }}
            />
          )}
          {panel === "menu" && (
            <div className="menu">
              {nav}
              <button onClick={requestPiece}>Request a piece</button>
              <button onClick={favourites}>
                <Heart size={18} /> Favourites ({saved.length})
              </button>
              {choices.map((c) => (
                <button key={c} onClick={() => browse(c)}>
                  {c}
                </button>
              ))}
              <button onClick={() => browse("Archive")}>Sold archive</button>
              <button onClick={() => show("help")}>Shipping & returns</button>
              {!__DEMO__ && <Support phone={settings.phone} />}
              <a href={sellerLink}>Seller dashboard</a>
            </div>
          )}
          {Object.hasOwn(policyTitles, panel) && (
            <section className="stack storePolicy">
              <StorePolicy name={panel} settings={settings} />
              <h3>Get in touch</h3>
              <ContactLinks settings={settings} />
            </section>
          )}
          {panel === "help" && (
            <div className="stack">
              <h3>How to order</h3>
              <p>
                {db.upi || db.paymentMode
                  ? "Check out as a guest for delivery in India. When a delivery fee needs confirmation, ask the seller on WhatsApp."
                  : "Send your bag to the seller on WhatsApp to confirm availability and payment."}
              </p>
              {db.upi && (
                <p>
                  Pay by UPI and submit your 12-digit reference within 15
                  minutes. We typically confirm orders within 4–5 hours. If you
                  already paid, please contact us before paying again.
                </p>
              )}
              {!__DEMO__ && <Support phone={settings.phone} />}
              {["shipping", "returns", "privacy"].map((name) => (
                <React.Fragment key={name}>
                  <h3>{policyTitles[name]}</h3>
                  <StorePolicy name={name} settings={settings} />
                </React.Fragment>
              ))}
            </div>
          )}
          {panel === "filter" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setPage(1);
                chooseDept(f.get("dept"));
                cat(f.get("category"));
                setSize(f.get("size"));
                only(f.has("stock"));
                highlight(f.has("featured"));
                close();
                jumpToGrid();
              }}
            >
              <label>
                Department
                <select name="dept" defaultValue={dept}>
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <select name="category" defaultValue={category}>
                  <option value="">All categories</option>
                  {choices.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Size
                <select name="size" defaultValue={size}>
                  <option value="">All sizes</option>
                  {sizes.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  name="stock"
                  defaultChecked={available}
                />{" "}
                Available only
              </label>
              <label>
                <input
                  type="checkbox"
                  name="featured"
                  defaultChecked={feature}
                />{" "}
                Featured picks
              </label>
              <button className="btn">Apply filters</button>
              <button type="button" onClick={() => browse()}>
                Clear all
              </button>
            </form>
          )}
          {panel === "search" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const q = new FormData(e.currentTarget).get("q");
                browse();
                search(q);
              }}
            >
              <input
                name="q"
                placeholder="Try bomber, denim or Drop 007"
                aria-label="Search terms"
                autoFocus
                defaultValue={query}
              />
              <button className="btn">Search</button>
            </form>
          )}
          {panel === "detail" &&
            (product ? (
              <Detail
                guide={() => setGuideOpen(true)}
                p={product}
                now={now}
                add={() => add(product)}
                inBag={bag.includes(itemId)}
                saved={saved.includes(itemId)}
                favourite={() => favourite(itemId)}
                working={working}
              />
            ) : (
              <p>That piece is no longer listed.</p>
            ))}
          {panel === "bag" && (
            <Bag
              {...{ bag, db, now, update, browse, refresh }}
              signedIn={!!account}
              track={track}
              checkout={() => {
                selectOffer(null);
                show("delivery");
              }}
            />
          )}
          {panel === "delivery" && (
            <Delivery
              ids={custom ? [custom.id] : bag}
              account={account}
              requestId={custom?.id}
              db={
                custom
                  ? {
                      ...db,
                      ...offerCatalog(custom),
                      settings: { ...db.settings, fee: 0 },
                    }
                  : db
              }
              now={now}
              refresh={refresh}
              back={() => (custom ? openMember("requests") : show("bag"))}
              done={(r) => {
                confirmOrder(r);
                finish(r);
                show("confirmation");
              }}
            />
          )}
          {panel === "confirmation" && (
            <Confirmation
              key={result.ref}
              phone={settings.phone}
              now={now}
              initial={result}
              finish={finish}
              close={close}
            />
          )}
        </Sheet>
      )}
      {guideOpen && (
        <Sheet title="Size guide" close={() => setGuideOpen(false)}>
          <SizeGuide piece={panel === "detail" ? product : null} />
        </Sheet>
      )}
    </>
  );
}
function Detail({ guide, p, now, add, inBag, saved, favourite, working }) {
  const [i, set] = useState(0),
    [zoom, big] = useState(false),
    start = useRef(null),
    n = p.photos.length;
  const flip = (d) => set((i + d + n) % n);
  const current = status(p, now);
  return (
    <div className="detail">
      <div
        className={"gallery " + (zoom ? "zoom" : "")}
        onTouchStart={(e) => {
          start.current = e.touches.length === 1 ? e.touches[0] : null;
        }}
        onTouchCancel={() => {
          start.current = null;
        }}
        onTouchEnd={(e) => {
          const origin = start.current;
          start.current = null;
          if (!origin || n < 2 || e.touches.length) return;
          const end = e.changedTouches[0];
          const dx = end.clientX - origin.clientX;
          const dy = end.clientY - origin.clientY;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5)
            flip(dx < 0 ? 1 : -1);
        }}
      >
        <img
          src={p.photos[i] || p.photos[0]}
          alt={p.name}
          key={i}
          onClick={() => big(!zoom)}
        />
        {n > 1 && (
          <>
            <button
              aria-label="Previous photo"
              className="prev"
              onClick={() => flip(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next photo"
              className="next"
              onClick={() => flip(1)}
            >
              <ChevronRight />
            </button>
            <span className="dots">
              {p.photos.map((_, k) => (
                <i className={i === k ? "on" : ""} key={k} />
              ))}
            </span>
          </>
        )}
        <button
          aria-label="Toggle full photo"
          className="expand"
          onClick={() => big(!zoom)}
        >
          {zoom ? <X /> : <Expand size={18} />}
        </button>
      </div>
      <div className="detailInfo">
        <DropMark id={p.id} />
        <div className="tag">
          <b>1 OF 1</b>
          {code(p.id)}
          <i />
        </div>
        <div className="eventSelect">
          <h2>{p.name}</h2>
          <button
            className="wine"
            disabled={working}
            onClick={favourite}
            aria-pressed={saved}
            aria-label={saved ? "Remove from favourites" : "Add to favourites"}
          >
            <Heart fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <small>
          {department(p)} · {p.category}
        </small>
        <div className="flex items-center gap-3 flex-wrap">
          <Cost p={p} now={now} />
          <small>
            {p.included ? "Shipping included" : "Delivery shown in bag"}
          </small>
        </div>
        <Deadline p={p} now={now} />
        {!!percent(p, now) && (
          <p className="wine">
            {percent(p, now)}% off
            {retailComparison(p, now) &&
              " our shop price of " + money(p.price)}{" "}
            {offerEnd(p, now) > 0 && "until " + ist(offerEnd(p, now))}
          </p>
        )}
        <div className="rule fitRow">
          <p>
            <b>Size</b> {p.size}{" "}
            {p.fit && (
              <>
                <b className="ml-6">Fit</b> {p.fit}
              </>
            )}
          </p>
          <button className="fitLink" onClick={guide} aria-haspopup="dialog">
            <Ruler size={17} aria-hidden="true" /> Size guide
          </button>
        </div>
        <p>
          <b>Condition</b> {p.condition}
        </p>
        {["Measurements", "Fabric & care"].map((v, j) => (
          <details key={v}>
            <summary>
              {v}
              <Plus size={19} />
            </summary>
            {(j ? p.care : p.measure) ||
              "Ask the seller for details before buying."}
          </details>
        ))}
        <button disabled={current !== "live"} onClick={add} className="btn">
          <ShoppingBag size={20} />
          {current === "reserved"
            ? p.checkout
              ? "Checkout in progress"
              : "On hold · " + mins(p.until - now) + " min left"
            : current === "sold"
              ? "Sold"
              : inBag
                ? "View in bag"
                : "Add to bag"}
        </button>
        <small>
          {current === "live"
            ? "Your bag doesn’t reserve this piece."
            : "One of a kind"}
        </small>
      </div>
    </div>
  );
}
function Bag({
  track,
  signedIn,
  bag,
  db,
  now,
  update,
  browse,
  refresh,
  checkout,
}) {
  const [draft, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const list = bag.map((id) => db.items.find((x) => x.id === id));
  const valid =
    list.length > 0 && list.every((p) => p && status(p, now) === "live");
  const estimate = valid ? quote(db, bag, now) : null;
  const online =
    valid && (db.upi || db.paymentMode) ? summary(db, bag, now) : null;
  const canPay = online?.total != null;
  async function prepare() {
    wait(true);
    fail("");
    set("");
    try {
      const final = await recheck(bag);
      if (
        final.message !== estimate.message ||
        final.phone !== estimate.phone
      ) {
        await refresh();
        throw Error(
          "Price or details changed. Check the updated bag and try again.",
        );
      }
      if (__DEMO__) set(final.message);
      else if (final.phone)
        location.assign(
          "https://wa.me/" +
            final.phone +
            "?text=" +
            encodeURIComponent(final.message),
        );
      else fail("The seller hasn’t connected WhatsApp yet.");
    } catch (e) {
      fail(e.message);
      refresh();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack bag">
      {!__DEMO__ && <Recent open={track} />}
      {!bag.length && <p>Your bag is empty.</p>}
      {list.map((p, i) => (
        <div className="row" key={bag[i]}>
          {p && <img alt="" src={p.photos[0]} />}
          <div>
            <h3>{p?.name || "No longer listed"}</h3>
            {p && (
              <>
                <small>
                  {[dropLabel(p.id), p.size, p.fit].filter(Boolean).join(" · ")}
                </small>
                {status(p, now) === "live" ? (
                  <Cost {...{ p, now }} />
                ) : (
                  <p className="wine">
                    Unavailable ·{" "}
                    {status(p, now) === "draft"
                      ? "listing ended"
                      : status(p, now)}
                  </p>
                )}
              </>
            )}
            <button
              className="link"
              onClick={() => {
                update(bag.filter((id) => id !== bag[i]));
                set("");
                fail("");
              }}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      {valid ? (
        <>
          <div className="receipt">
            <div>
              <b>THRIFTANNIC</b>
              <i />
            </div>
            <div>
              Subtotal<span>{money(estimate.total)}</span>
            </div>
            <div>
              Shipping
              <span>
                {estimate.included || online?.shipping === 0
                  ? "Included"
                  : canPay
                    ? money(online.shipping)
                    : "Confirm in chat"}
              </span>
            </div>
            <strong>
              {estimate.included || canPay ? "Total" : "Before shipping"}{" "}
              <b>{money(online?.total ?? estimate.total)}</b>
            </strong>
          </div>
          {canPay ? (
            <>
              <button className="btn" disabled={busy} onClick={checkout}>
                {signedIn ? "Checkout" : "Guest checkout"}{" "}
                <ArrowLeft className="rotate-180" size={18} />
              </button>
              <small className="text-center">
                {__DEMO__
                  ? "Demo checkout · No charge"
                  : db.upi
                    ? "Pay by UPI · No account needed"
                    : db.paymentMode === "test"
                      ? "Razorpay test mode"
                      : "Pay with Razorpay · No account needed"}
              </small>
            </>
          ) : (
            <p className="text-center">
              Confirm availability and shipping with the seller before you pay.
            </p>
          )}
          {__DEMO__ || db.settings.phone ? (
            <button
              className={canPay ? "link" : "btn"}
              disabled={busy}
              onClick={prepare}
            >
              <MessageCircle />
              {busy
                ? "Checking…"
                : __DEMO__
                  ? "Preview WhatsApp message"
                  : canPay
                    ? "Order on WhatsApp"
                    : "Continue to WhatsApp"}
            </button>
          ) : (
            !canPay && (
              <small>Contact the shop on Instagram to arrange delivery.</small>
            )
          )}
          {draft && draft === estimate.message && (
            <div className="notice">
              <b>Preview only · Nothing sent</b>
              <p className="whitespace-pre-wrap">{draft}</p>
            </div>
          )}
        </>
      ) : (
        bag.length > 0 && <p>Remove unavailable pieces to continue.</p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="link" onClick={() => browse()}>
        Keep shopping
      </button>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
