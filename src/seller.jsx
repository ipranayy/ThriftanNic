import { RequestQueue } from "./members";
import React, { useState } from "react";
import {
  Settings2,
  Plus,
  Check,
  Star,
  X,
  ArrowLeft,
  SlidersHorizontal,
  Upload,
  ChevronUp,
  ChevronDown,
  Calendar,
  Search,
} from "lucide-react";
import { UPISettings, ReviewBadge } from "./upi";
import { Orders } from "./payment";
import { Package, ImagePlus } from "lucide-react";
import { photo } from "./api";
import {
  department,
  departments,
  eventPiece,
  shopContact,
  retailComparison,
  liveEvent,
  categories,
  code,
  money,
  price,
  percent,
  status,
  mins,
  ist,
} from "./store";
const tabs = ["Live", "Reserved", "Drafts", "Sold"];
export default function Seller({ db, now, Logo, Sheet, save, busy, refresh }) {
  const [tab, changeTab] = useState("Live"),
    [term, search] = useState(""),
    [selection, select] = useState([]),
    [panel, open] = useState(null),
    [message, notify] = useState("");

  const list = db.items.filter(
    (p) =>
      tab ===
        {
          live: "Live",
          reserved: "Reserved",
          sold: "Sold",
          draft: "Drafts",
        }[status(p, now)] &&
      [p.name, code(p.id), p.category, department(p)]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase().trim()),
  );
  const sale = liveEvent(db, now);
  const selectable = list.filter((p) => !p.checkout);
  function reset(t) {
    select([]);
    changeTab(t);
    search("");
  }
  async function run(action, label, dest = tab) {
    if (await save(action)) {
      open(null);
      select([]);
      if (dest !== tab || action.type === "save") reset(dest);
      notify(label);
      clearTimeout(window.inventoryToast);
      window.inventoryToast = setTimeout(() => notify(""), 3200);
    }
  }
  function action(p, type, label, dest, ask) {
    return (
      <button
        key={type}
        disabled={busy}
        onClick={() => {
          if (ask && !confirm(ask)) return;
          run({ type, id: p.id, ids: [p.id] }, p.name + " updated", dest);
        }}
      >
        {label}
      </button>
    );
  }
  const toggle = (id) =>
    select(
      selection.includes(id)
        ? selection.filter((v) => v !== id)
        : [...selection, id],
    );
  return (
    <>
      <header className="navBar sellerNav">
        <Logo />
        <div className="tools">
          <a href="/">
            <ArrowLeft size={17} /> Shop
          </a>
          <button
            aria-label="Store settings"
            onClick={() => open({ type: "Store settings" })}
          >
            <Settings2 />
          </button>
        </div>
      </header>
      <main className="seller">
        {__DEMO__ && (
          <div className="notice demo">
            <span>Sample inventory · Saved on this browser only</span>
            <button
              className="link"
              onClick={() => {
                if (
                  confirm("Replace local edits with the original sample stock?")
                )
                  run({ type: "reset" }, "Preview reset", "Live");
              }}
            >
              Reset demo
            </button>
          </div>
        )}
        <div className="flex items-center justify-between">
          <h1>Inventory</h1>
          <button className="btn" onClick={() => open({ type: "Add piece" })}>
            <Plus size={18} /> Add piece
          </button>
        </div>
        <button
          className="orderButton"
          onClick={() => open({ type: "Orders" })}
        >
          <Package size={18} /> Orders{" "}
          <ReviewBadge active={panel?.type !== "Orders"} />
        </button>
        {!__DEMO__ && !db.settings.phone && (
          <button
            className="notice"
            onClick={() => open({ type: "Store settings" })}
          >
            Add a WhatsApp number in Store settings for enquiries and shipping
            quotes.
          </button>
        )}
        <button
          className="orderButton"
          onClick={() => open({ type: "Requests" })}
        >
          <ImagePlus size={18} /> Requests{" "}
          <span>Source pieces & send offers →</span>
        </button>
        <button
          className="orderButton eventAdmin"
          onClick={() => open({ type: "Event sale" })}
        >
          <Calendar size={18} /> Event sale{" "}
          <span>
            {sale
              ? db.event.title + " · Live"
              : db.event?.active && db.event.ends && db.event.ends <= now
                ? "Ended"
                : db.event
                  ? "Hidden · Edit sale"
                  : "Set up a sale"}{" "}
            →
          </span>
        </button>
        <button
          className="orderButton"
          onClick={() => open({ type: "Our customers" })}
        >
          <ImagePlus size={18} /> Our customers{" "}
          <span>{db.stories?.length || 0} published · Manage →</span>
        </button>
        <div className="tabs">
          {tabs.map((t) => (
            <button
              className={tab === t ? "active" : ""}
              key={t}
              onClick={() => reset(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="searchLine">
          <Search />
          <input
            value={term}
            onChange={(e) => {
              search(e.target.value);
              select([]);
            }}
            placeholder="Search inventory"
            aria-label="Search inventory"
          />
        </div>
        {selectable.length > 0 && tab !== "Sold" && (
          <div className="bulk">
            <label>
              <input
                type="checkbox"
                checked={selection.length === selectable.length}
                onChange={(e) =>
                  select(e.target.checked ? selectable.map((p) => p.id) : [])
                }
              />
              {selection.length ? selection.length + " selected" : "Select all"}
            </label>
            {selection.length > 0 && (
              <div>
                <button
                  onClick={() =>
                    open({ type: "Promote pieces", ids: selection })
                  }
                >
                  Promote
                </button>
                {tab === "Drafts" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(
                        { type: "publish", ids: selection },
                        "Published",
                        "Live",
                      )
                    }
                  >
                    Publish selected
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {list.map((p) => {
          const s = status(p, now),
            display = eventPiece(db, p);
          return (
            <div key={p.id} className="row item">
              {tab !== "Sold" && (
                <input
                  type="checkbox"
                  disabled={!!p.checkout}
                  aria-label={"Select " + p.name}
                  checked={selection.includes(p.id)}
                  onChange={() => toggle(p.id)}
                />
              )}
              <img src={p.photos[0]} loading="lazy" alt="" />
              <div>
                <h3>
                  {p.featured && (
                    <Star
                      aria-label="Featured"
                      size={16}
                      className="wine inline"
                      fill="currentColor"
                    />
                  )}{" "}
                  {p.name}
                </h3>
                <small>
                  {!!p.listUntil && (
                    <b className="wine">
                      {p.listUntil <= now
                        ? p.checkout
                          ? "Checkout pending"
                          : "Listing ended · Publish to relist"
                        : "Listed until " + ist(p.listUntil)}
                      <br />
                    </b>
                  )}
                  {code(p.id)} · {department(p)} · {p.size} ·{" "}
                  {money(price(display, now))}{" "}
                  {!!percent(display, now) &&
                    " · " + percent(display, now) + "% off"}{" "}
                  {sale?.ids.includes(p.id) && (
                    <b className="wine"> · {db.event.title}</b>
                  )}
                  {s === "reserved" &&
                    !p.checkout &&
                    " · " + mins(p.until - now) + " min left"}{" "}
                </small>
                {p.checkout ? (
                  <p className="wine">In checkout · See Orders</p>
                ) : (
                  <div className="actions">
                    {s === "live" &&
                      action(p, "hold", "Hold 15 min", "Reserved")}
                    {s === "reserved" &&
                      action(p, "release", "Release", "Live")}
                    {["live", "reserved"].includes(s) &&
                      action(
                        p,
                        "sold",
                        "Mark sold",
                        tab,
                        "Mark " + p.name + " sold?",
                      )}
                    {s === "sold" ? (
                      action(
                        p,
                        "restore",
                        "Relist",
                        "Live",
                        "Make this piece available again?",
                      )
                    ) : (
                      <button
                        onClick={() =>
                          open({ type: "Promote piece", ids: [p.id] })
                        }
                      >
                        Promote
                      </button>
                    )}
                    {s === "draft" && action(p, "publish", "Publish", "Live")}
                    <button onClick={() => open({ type: "Edit piece", p })}>
                      Edit
                    </button>
                    {s === "live" && action(p, "hide", "Unpublish", "Drafts")}
                    {["draft", "sold"].includes(s) &&
                      action(
                        p,
                        "delete",
                        "Delete",
                        tab,
                        "Permanently delete this listing? Keep original photos elsewhere.",
                      )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {!list.length && <p className="empty">No pieces here yet.</p>}
      </main>
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {panel && (
        <Sheet title={panel.type} close={() => !busy && open(null)}>
          {panel.type === "Our customers" ? (
            <Stories stories={db.stories || []} busy={busy} run={run} />
          ) : panel.type === "Event sale" ? (
            <EventEditor {...{ db, now, busy, run }} />
          ) : panel.type === "Orders" ? (
            <Orders refresh={refresh} />
          ) : panel.type === "Requests" ? (
            <RequestQueue />
          ) : panel.ids ? (
            <Promo
              key={panel.ids.join()}
              db={db}
              items={db.items.filter((p) => panel.ids.includes(p.id))}
              now={now}
              busy={busy}
              run={run}
            />
          ) : panel.type === "Store settings" ? (
            <Settings value={db.settings} busy={busy} run={run} />
          ) : (
            <Edit
              key={panel.p?.id || 0}
              p={panel.p}
              now={now}
              run={run}
              busy={busy}
            />
          )}
        </Sheet>
      )}
    </>
  );
}
function Switch({ title, description, checked, onChange, icon }) {
  return (
    <label className="switch">
      <span>
        {icon}
        {title}
        {description && <small>{description}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
function useRetail(items, initial, until = 0) {
  const [showRetail, show] = useState(initial);
  const [amounts, set] = useState({});
  const [expiry, end] = useState(
    until ? new Date(until + 19800000).toISOString().slice(0, 16) : "",
  );
  const retailEnds = showRetail && expiry ? Date.parse(expiry + "+05:30") : 0;
  const amount = (p) => amounts[p.id] ?? (p.retail ? p.retail / 100 : "");
  const retailPrices = showRetail
    ? Object.fromEntries(
        items.map((p) => [p.id, Math.round(Number(amount(p)) * 100)]),
      )
    : undefined;
  return {
    showRetail,
    show,
    amount,
    edit: (p, v) => set((old) => ({ ...old, [p.id]: v })),
    expiry,
    end,
    value: { showRetail, retailPrices, retailEnds },
  };
}

function RetailEditor({ model, items, now, bulk = false, event = false }) {
  return (
    <section className="retailEditor">
      {bulk ? (
        <label>
          Retail comparison
          <select
            value={
              model.showRetail === undefined
                ? "keep"
                : model.showRetail
                  ? "on"
                  : "off"
            }
            onChange={(e) =>
              model.show(
                e.target.value === "keep" ? undefined : e.target.value === "on",
              )
            }
          >
            <option value="keep">Leave comparisons unchanged</option>
            <option value="on">Show retail prices</option>
            <option value="off">Hide retail prices</option>
          </select>
        </label>
      ) : (
        <Switch
          title="Show retail price"
          checked={model.showRetail}
          onChange={model.show}
        />
      )}
      <small>
        Display only. Checkout stays the same. A separate discount still reduces
        the selling price.
      </small>
      {model.showRetail && (
        <>
          <small>
            Use the original brand tag or a documented retail price for each
            piece. {event ? "The comparison runs with the event." : ""}
          </small>
          {items.length === 0 && (
            <small>Select pieces below to enter their retail prices.</small>
          )}
          {items.map((p) => {
            const shop = price(p, now),
              retail = model.value.retailPrices[p.id];
            return (
              <div className="retailEntry" key={p.id}>
                <label>
                  <span>
                    {code(p.id)} · {p.name}
                    <small>Original retail price (₹)</small>
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="999999"
                    step=".01"
                    placeholder="₹"
                    required
                    inputMode="decimal"
                    value={model.amount(p)}
                    onChange={(e) => model.edit(p, e.target.value)}
                  />
                </label>
                <div aria-live="polite">
                  Buyer pays <b>{money(shop)}</b>
                  {retail > shop ? (
                    <strong>{money(retail - shop)} below retail</strong>
                  ) : retail > 0 ? (
                    <small>
                      Hidden because retail is at or below your selling price.
                    </small>
                  ) : null}
                </div>
              </div>
            );
          })}
          {!event && (
            <label>
              Hide comparison after (optional, IST)
              <input
                type="datetime-local"
                value={model.expiry}
                onChange={(e) => model.end(e.target.value)}
              />
            </label>
          )}
        </>
      )}
    </section>
  );
}
function Promo({ db, items, run, now, busy }) {
  const p = items[0],
    bulk = items.length > 1;
  const currentCompare =
    !!p.showRetail && (!p.retailEnds || p.retailEnds > now);
  const retail = useRetail(
    items,
    bulk ? undefined : currentCompare,
    !bulk && currentCompare ? p.retailEnds : 0,
  );
  const [featured, mark] = useState(bulk ? undefined : p.featured);
  const [mode, setMode] = useState(
    bulk ? "keep" : percent(p, now) ? "on" : "off",
  );
  const [discount, set] = useState(String(percent(p, now) || 25)),
    [custom, manual] = useState(![10, 25, 50].includes(Number(discount)));
  const [expiry, end] = useState(
    !bulk && p.ends > now
      ? new Date(p.ends + 19800000).toISOString().slice(0, 16)
      : "",
  );
  const [banner, announce] = useState(!bulk && !!percent(p, now) && p.banner);
  const value = {
    ...retail.value,
    featured,
    discount:
      mode === "keep" ? undefined : mode === "off" ? 0 : Number(discount),
    ends: mode === "on" && expiry ? Date.parse(expiry + ":00+05:30") : 0,
    banner,
  };
  const invalid =
    mode === "on" &&
    (!Number.isInteger(value.discount) ||
      value.discount < 1 ||
      value.discount > 99 ||
      (value.ends && value.ends <= now));
  const previews = items.map((x) => ({
    ...eventPiece(db, x),
    showRetail: retail.showRetail ?? x.showRetail,
    retailEnds:
      retail.showRetail === undefined ? x.retailEnds : retail.value.retailEnds,
    retail: retail.value.retailPrices?.[x.id] ?? x.retail,
    featured: featured ?? x.featured,
    discount: value.discount ?? x.discount,
    ends: mode === "keep" ? x.ends : value.ends,
  }));
  return (
    <form
      className="stack promo"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid)
          run(
            { type: "promote", ids: items.map((x) => x.id), value },
            "Promotions saved",
          );
      }}
    >
      {bulk ? (
        <>
          <strong>{items.length} selected pieces</strong>
          <label>
            Highlight on homepage
            <select
              value={featured === undefined ? "keep" : featured ? "yes" : "no"}
              onChange={(e) =>
                mark(
                  e.target.value === "keep"
                    ? undefined
                    : e.target.value === "yes",
                )
              }
            >
              <option value="keep">Leave highlighting unchanged</option>
              <option value="yes">Highlight all</option>
              <option value="no">Remove highlights</option>
            </select>
          </label>
          <label>
            Discount
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="keep">Leave discounts unchanged</option>
              <option value="on">Apply discount to all</option>
              <option value="off">Remove discounts</option>
            </select>
          </label>
        </>
      ) : (
        <>
          <div className="row">
            <img alt="" src={p.photos[0]} />
            <div>
              <h3>{p.name}</h3>
              <p>
                {code(p.id)} · {p.size} · {money(p.price)}
              </p>
            </div>
          </div>
          <Switch
            title="Highlight on homepage"
            description="Show in Featured picks."
            icon={<Star size={21} />}
            checked={featured}
            onChange={mark}
          />
          <Switch
            title="Discount"
            description="Reduces the checkout price."
            checked={mode === "on"}
            onChange={(on) => setMode(on ? "on" : "off")}
          />
        </>
      )}
      {mode === "on" && (
        <>
          <div className="presets">
            {[10, 25, 50].map((n) => (
              <button
                key={n}
                className={!custom && Number(discount) === n ? "active" : ""}
                type="button"
                onClick={() => {
                  manual(false);
                  set(String(n));
                }}
              >
                {n}%
              </button>
            ))}
            <input
              aria-label="Custom percentage"
              placeholder="Custom %"
              inputMode="numeric"
              type="number"
              min="1"
              max="99"
              value={custom ? discount : ""}
              onChange={(e) => {
                manual(true);
                set(e.target.value);
              }}
            />
          </div>
          <label className="time">
            <Calendar size={18} /> End time
            <select
              aria-label="End time"
              value={expiry ? "yes" : "no"}
              onChange={(e) =>
                end(
                  e.target.value === "yes"
                    ? new Date(Date.now() + 19800000 + 86400000)
                        .toISOString()
                        .slice(0, 16)
                    : "",
                )
              }
            >
              <option value="no">No expiry</option>
              <option value="yes">Set time (IST)</option>
            </select>
          </label>
          {expiry && (
            <input
              type="datetime-local"
              aria-label="End date and time in India"
              required
              value={expiry}
              onChange={(e) => end(e.target.value)}
            />
          )}
          <Switch
            title="Show in moving banner"
            checked={banner}
            onChange={announce}
          />
          {!!invalid && (
            <p className="error">Use 1–99% and a future end time in India.</p>
          )}
        </>
      )}
      <RetailEditor model={retail} items={previews} now={now} bulk={bulk} />
      <h3>Shop preview</h3>
      {!invalid &&
        previews.map((x) => (
          <div key={x.id} className="preview row">
            <div className="relative">
              <img src={x.photos[0]} alt="" />
              {!retailComparison(x, now) && !!percent(x, now) && (
                <b className="saleTag">
                  {percent(x, now)}%<br />
                  OFF
                </b>
              )}
            </div>
            <div>
              {x.featured && <small className="wine">★ FEATURED</small>}
              <h3>{x.name}</h3>
              <b className="wine">{money(price(x, now))}</b>{" "}
              {retailComparison(x, now) ? (
                <small>
                  Retail <s>{money(x.retail)}</s>
                </small>
              ) : (
                !!percent(x, now) && <s>{money(x.price)}</s>
              )}
              <p>
                {x.size} · {x.fit}
              </p>
            </div>
          </div>
        ))}
      <button
        className="btn stickySave"
        disabled={
          busy ||
          !!invalid ||
          (bulk &&
            mode === "keep" &&
            featured === undefined &&
            retail.showRetail === undefined)
        }
      >
        Save changes
      </button>
    </form>
  );
}
function Photos({
  values,
  update,
  setLoading,
  limit = 5,
  caption = "Choose campaign photo",
}) {
  const [working, wait] = useState(false);
  async function add(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length + values.length > limit)
      return alert("Choose up to " + limit + " photos in total.");
    setLoading(true);
    wait(true);
    try {
      const list = [...values];
      for (const f of files) list.push(await photo(f));
      update(list);
    } catch (e) {
      alert("Upload failed. " + e.message);
    } finally {
      setLoading(false);
      wait(false);
    }
  }
  return (
    <div>
      <div className="thumbs">
        {values.map((v, i) => (
          <div key={i}>
            <img src={v} alt={"Photo " + (i + 1)} />
            <button
              type="button"
              disabled={working}
              aria-label={"Remove photo " + (i + 1)}
              onClick={() => update(values.filter((_, j) => i !== j))}
            >
              <X size={15} />
            </button>
            {i > 0 && (
              <button
                type="button"
                disabled={working}
                onClick={() => update([v, ...values.filter((_, j) => i !== j)])}
              >
                Cover
              </button>
            )}
          </div>
        ))}
      </div>
      {values.length < limit && (
        <label className="upload">
          <Upload size={18} />{" "}
          {working
            ? "Compressing and uploading…"
            : limit === 1
              ? caption
              : "Add photos · up to 5"}
          <input
            disabled={working}
            type="file"
            accept="image/*"
            multiple={limit > 1}
            onChange={add}
          />
        </label>
      )}
    </div>
  );
}
function Stories({ stories, busy, run }) {
  const [index, pick] = useState(null),
    [pics, set] = useState([]),
    [working, wait] = useState(false);
  const entry = stories[index];
  if (index === null)
    return (
      <div className="stack">
        <p>
          Publish up to 24 customer photos and reviews above the footer. Newest
          first.
        </p>
        <button
          className="btn"
          disabled={stories.length >= 24}
          onClick={() => pick(-1)}
        >
          Add customer
        </button>
        {stories.map((x, i) => (
          <div className="storyRow" key={i}>
            <img src={x.photo} alt="" />
            <div>
              <b>{x.name}</b>
              <p>{x.review}</p>
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  set([x.photo]);
                  pick(i);
                }}
              >
                Edit
              </button>
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  if (confirm("Remove this photo and review from the shop?"))
                    run(
                      { type: "story", index: i, remove: true },
                      "Review removed",
                    );
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        run(
          {
            type: "story",
            index,
            value: {
              name: data.get("name"),
              review: data.get("review"),
              photo: pics[0],
              consent: data.has("consent"),
            },
          },
          "Customer story published",
        );
      }}
    >
      <Photos
        values={pics}
        update={set}
        setLoading={wait}
        limit={1}
        caption="Choose customer photo"
      />
      <label>
        Public name or initials
        <input name="name" required maxLength={50} defaultValue={entry?.name} />
      </label>
      <label>
        Customer review
        <textarea
          name="review"
          rows={5}
          required
          maxLength={400}
          defaultValue={entry?.review}
        />
      </label>
      <label>
        <input type="checkbox" required name="consent" /> I have permission to
        publish this photo, name and review.
      </label>
      <button className="btn" disabled={!pics.length || busy || working}>
        Publish review
      </button>
      <button
        type="button"
        disabled={busy || working}
        onClick={() => {
          pick(null);
          set([]);
        }}
      >
        Cancel
      </button>
    </form>
  );
}
function Edit({ now, p, run, busy }) {
  const [pics, update] = useState(p?.photos || []),
    [working, wait] = useState(false);
  function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    const publish = e.nativeEvent.submitter?.value === "live";
    run(
      {
        type: "save",
        id: p?.id,
        publish,
        value: {
          ...v,
          photos: pics,
          listUntil: v.listUntil ? Date.parse(v.listUntil + "+05:30") : 0,
          price: Math.round(Number(v.price) * 100),
          included: !!v.included,
        },
      },
      "Piece saved",
      p ? undefined : publish ? "Live" : "Drafts",
    );
  }
  return (
    <form className="stack" onSubmit={submit}>
      <Photos values={pics} update={update} setLoading={wait} />
      <label>
        Department
        <select name="department" defaultValue={department(p || {})}>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label>
        Piece name
        <input
          name="name"
          maxLength={70}
          defaultValue={p?.name}
          placeholder="Vintage Bomber"
          required
        />
      </label>
      <div className="pair">
        <label>
          Shop price (₹)
          <input
            name="price"
            defaultValue={p ? p.price / 100 : ""}
            type="number"
            inputMode="decimal"
            step=".01"
            min="1"
            max="999999"
            required
          />
        </label>
        <label>
          Category
          <select name="category" defaultValue={p?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="pair">
        <label>
          Size
          <input
            required
            name="size"
            maxLength={20}
            placeholder="M–L"
            defaultValue={p?.size}
          />
        </label>
        <label>
          Fit
          <input
            name="fit"
            maxLength={32}
            placeholder="Cropped"
            defaultValue={p?.fit}
          />
        </label>
      </div>
      <label>
        Condition & flaws
        <input
          name="condition"
          required
          maxLength={250}
          defaultValue={p?.condition}
          placeholder="Light wear on cuffs"
        />
      </label>
      <label>
        Measurements
        <input
          name="measure"
          maxLength={240}
          defaultValue={p?.measure}
          placeholder="Chest 42″ · Length 24″"
        />
      </label>
      <label>
        Fabric & care
        <input name="care" maxLength={200} defaultValue={p?.care} />
      </label>
      <label>
        <input name="included" type="checkbox" defaultChecked={p?.included} />{" "}
        Shipping included
      </label>
      {p?.state !== "sold" && (
        <label>
          List until (optional · IST)
          <input
            type="datetime-local"
            name="listUntil"
            defaultValue={
              p?.listUntil > now
                ? new Date(p.listUntil + 19800000).toISOString().slice(0, 16)
                : ""
            }
          />
          <small>
            Show a countdown, then move to Drafts. Leave blank to keep listed.
            Existing checkouts can finish.
          </small>
        </label>
      )}
      {!pics.length && <small>Add a photo to save this piece.</small>}
      <button className="btn" disabled={busy || working || !pics.length}>
        {p ? "Save changes" : "Save draft"}
      </button>
      {!p && (
        <button
          className="btn outlineBtn"
          value="live"
          disabled={busy || working || !pics.length}
        >
          Publish now
        </button>
      )}
    </form>
  );
}
function Settings({ value, run, busy }) {
  const [photos, set] = useState(value.hero ? [value.hero] : []),
    [working, wait] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          {
            type: "settings",
            value: {
              ...Object.fromEntries(new FormData(e.currentTarget)),
              hero: photos[0] || "",
              fee:
                e.currentTarget.elements.fee.value === ""
                  ? null
                  : Math.round(
                      Number(e.currentTarget.elements.fee.value) * 100,
                    ),
            },
          },
          "Settings updated",
        );
      }}
    >
      {__DEMO__ && (
        <small>This preview never sends orders. Use sample details only.</small>
      )}
      <label>
        WhatsApp with country code
        <input
          name="phone"
          type="tel"
          defaultValue={value.phone}
          placeholder="+91 …"
        />
      </label>
      <details className="footerSetup">
        <summary>
          Footer &amp; social links <Plus size={17} />
        </summary>
        <div className="stack">
          <small>
            These details appear in the public footer. The phone number is used
            for calls and WhatsApp in the footer. Checkout uses the number
            above.
          </small>
          <label>
            Public contact email
            <input
              type="email"
              name="contactEmail"
              defaultValue={value.contactEmail || shopContact.contactEmail}
              maxLength={254}
              required
            />
          </label>
          <label>
            Public phone with country code
            <input
              type="tel"
              name="contactPhone"
              defaultValue={value.contactPhone || shopContact.contactPhone}
              maxLength={24}
              required
            />
          </label>
          <label>
            Facebook page URL (optional)
            <input
              name="facebook"
              type="url"
              defaultValue={value.facebook || ""}
              placeholder="https://www.facebook.com/…"
              maxLength={500}
            />
            <small>Leave blank to show only the icon.</small>
          </label>
          <small>
            Leave the policy fields below blank to use the shop’s default
            wording.
          </small>
          <label>
            Terms of service
            <textarea
              name="terms"
              rows={5}
              maxLength={3000}
              defaultValue={value.terms || ""}
            />
          </label>
          <label>
            Privacy policy
            <textarea
              name="privacy"
              rows={5}
              maxLength={3000}
              defaultValue={value.privacy || ""}
            />
          </label>
        </div>
      </details>
      {!__DEMO__ && <UPISettings value={value} />}
      <label>
        Announcement
        <input
          maxLength={90}
          name="banner"
          defaultValue={value.banner}
          placeholder="Optional shop news"
        />
      </label>
      <label>
        Flat shipping per order (₹)
        <input
          name="fee"
          type="number"
          min="0"
          max="9999"
          step="0.01"
          defaultValue={value.fee == null ? "" : value.fee / 100}
          placeholder="Confirm in WhatsApp"
        />
        <small>
          Leave blank to quote through WhatsApp. Orders with shipping included
          always have free delivery.
        </small>
      </label>
      <label>
        Shipping policy
        <textarea
          name="shipping"
          maxLength={500}
          defaultValue={value.shipping}
        />
      </label>
      <label>
        Return policy
        <textarea name="returns" maxLength={500} defaultValue={value.returns} />
      </label>
      <div>
        <h3>Homepage photo</h3>
        <small>
          Landscape with subjects on the right. Leave empty to use the default.
        </small>
      </div>
      <Photos limit={1} values={photos} update={set} setLoading={wait} />
      <button className="btn" disabled={busy || working}>
        Save settings
      </button>
    </form>
  );
}

function EventEditor({ db, now, busy, run }) {
  const e = db.event || {};
  const [active, enable] = useState(!!e.active && (!e.ends || e.ends > now));
  const [pics, update] = useState(e.photo ? [e.photo] : []);
  const [working, wait] = useState(false);
  const [ids, pick] = useState(e.ids || []);
  const [query, search] = useState("");
  const [discount, setRate] = useState(e.discount ?? "");
  const items = db.items.filter((p) => p.state !== "sold");
  const selected = items
    .filter((p) => ids.includes(p.id))
    .map((p) => ({ ...p, eventRate: Number(discount) || 0 }));
  const retail = useRetail(selected, !!e.showRetail);
  const matches = items.filter((p) =>
    [p.name, code(p.id), department(p), p.category]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const saveEvent = (ev) => {
    ev.preventDefault();
    const data = new FormData(ev.currentTarget);
    const ends = data.get("ends");
    run(
      {
        type: "event",
        value: {
          active,
          title: data.get("title"),
          photo: pics[0] || "",
          ids,
          discount: Number(discount),
          ...retail.value,
          ends: ends ? Date.parse(ends + "+05:30") : 0,
        },
      },
      active ? "Event sale updated" : "Event sale saved and hidden",
    );
  };
  return (
    <form className="stack eventForm" onSubmit={saveEvent}>
      <Switch
        title="Show event in shop"
        checked={active}
        onChange={enable}
        description="Switch off to hide the event and restore normal pricing."
      />
      <label>
        Event name
        <input
          name="title"
          required
          maxLength={40}
          defaultValue={e.title || ""}
          placeholder="Diwali Sale"
        />
      </label>
      <div>
        <h3>Event artwork</h3>
        <small>
          Upload one finished poster or photo. The whole image will show. Remove
          it to choose another.
        </small>
      </div>
      <Photos limit={1} values={pics} update={update} setLoading={wait} />
      <label>
        Event discount (%)
        <input
          type="number"
          min={0}
          max={99}
          step={1}
          value={discount}
          onChange={(ev) => setRate(ev.target.value)}
          placeholder="0"
        />
      </label>
      <small>
        Leave blank or enter 0 to keep selling prices. If discounts overlap, the
        lower price wins.
      </small>
      <RetailEditor model={retail} items={selected} now={now} event />
      <label>
        Ends in India (optional)
        <input
          type="datetime-local"
          name="ends"
          defaultValue={
            e.ends > now
              ? new Date(e.ends + 19800000).toISOString().slice(0, 16)
              : ""
          }
        />
      </label>
      <div className="eventSelect">
        <h3>Event pieces · {ids.length}</h3>
        <button
          className="link"
          type="button"
          disabled={!ids.length}
          onClick={() => pick([])}
        >
          Clear selection
        </button>
      </div>
      <small>
        These pieces stay in Shop all. Drafts join the event once published. The
        menu appears when at least one selected piece is live.
      </small>
      <input
        type="search"
        placeholder="Find by name, department or code"
        aria-label="Find event pieces"
        value={query}
        onChange={(ev) => search(ev.target.value)}
      />
      <div className="eventList">
        {matches.map((p) => {
          const checked = ids.includes(p.id);
          const preview = { ...p, eventRate: Number(discount) || 0 };
          return (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  pick(
                    checked ? ids.filter((id) => id !== p.id) : [...ids, p.id],
                  )
                }
              />
              <img loading="lazy" src={p.photos[0]} alt="" />
              <span>
                {p.name}
                <small>
                  {code(p.id)} · {department(p)} · {p.size} · {status(p, now)}
                </small>
              </span>
              <b>{money(price(checked ? preview : p, now))}</b>
            </label>
          );
        })}
        {!matches.length && (
          <p>
            {items.length
              ? "No matches"
              : "Add a piece to your inventory first."}
          </p>
        )}
      </div>
      <button
        className="btn stickySave"
        disabled={busy || working || (active && !ids.length)}
      >
        {active ? "Save & publish event" : "Save hidden event"}
      </button>
    </form>
  );
}
