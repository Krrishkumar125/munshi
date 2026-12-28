import { useLayoutEffect, useRef, useState } from "react";
import { makeId } from "../src/core/ledger";
import { addDays, sampleHindi, shopDay, type T } from "../src/pilot/book";
import {
  access,
  collections,
  daysPerPass,
  initialFilter,
  passFor,
  priceINR,
  reminder,
  type Filter,
  type Group,
  type Item,
} from "../src/pilot/collections";
import { I, Avatar, Person, Sheet, Notice, date, money, stateTitle, type Props } from "./ui";
import { ShareText } from "./Files";

export const offerEnabled = import.meta.env.VITE_COLLECTIONS !== "off";

// A single illustration with no external images or fonts.
function CalendarArt() {
  return (
    <svg viewBox="0 0 168 140" aria-hidden="true" className="calendar-art" fill="none">
      <ellipse cx="84" cy="126" rx="73" ry="8" fill="#073e36" />
      <path d="m26 99-14 26h93l20-28" fill="#dc8d41" stroke="#073e36" strokeWidth="3" />
      <g transform="rotate(-8 84 74)" stroke="#073e36" strokeWidth="3">
        <rect x="26" y="20" width="111" height="105" rx="14" fill="#c3dac0" />
        <rect x="26" y="15" width="111" height="104" rx="14" fill="#fff7db" />
        <path d="M26 43V29a14 14 0 0 1 14-14h83a14 14 0 0 1 14 14v14Z" fill="#ffac58" />
        {[46, 82, 117].map((x) => (
          <rect key={x} x={x - 4} y="5" width="8" height="22" rx="4" fill="#f9e9ba" />
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
          <rect
            key={i}
            x={40 + (i % 4) * 22}
            y={55 + Math.floor(i / 4) * 18}
            width="13"
            height="10"
            rx="3"
            fill={i === 5 ? "#ee9740" : "#c1dbca"}
            stroke="none"
          />
        ))}
      </g>
      <circle cx="126" cy="102" r="29" fill="#8dd9a2" stroke="#073e36" strokeWidth="4" />
      <path
        d="m112 103 9 9 19-21"
        stroke="#0b5342"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PassIntro({ p, today }: { p: Props; today: string }) {
  const { t, snap } = p;
  const pass = passFor(snap.passes, snap.book.shopId);
  const [token] = useState(() => makeId("demo"));
  const clock = access(pass, today) === "clock";
  return (
    <section className="card pass-card">
      <div className="pass-cover">
        <div className="c-eyebrow">
          <I name="shop" n={17} />
          {t(snap.book.shop, sampleHindi(snap.book, snap.book.shop))}
        </div>
        <CalendarArt />
        <h1>{t("Hafte ki vasooli", "हफ़्ते की वसूली")}</h1>
        <p>
          {t(
            "Kisne kab paise dene ka vaada kiya? Ek jagah dekhein.",
            "किसने कब पैसे देने का वादा किया? एक जगह देखें।",
          )}
        </p>
      </div>
      <div className="pass-body">
        {pass && (
          <div role="status" className="c-expired">
            {clock
              ? t("Phone ki tareekh jaanchein.", "फ़ोन की तारीख़ जाँचें।")
              : t("Demo khatam hua", "डेमो ख़त्म हुआ") +
                " · " +
                date(addDays(pass.start, daysPerPass - 1), t, true)}
          </div>
        )}
        <h2>{t("30 din ka demo", "३० दिन का डेमो")}</h2>
        <div className="c-dates">
          {date(today, t, true)} – {date(addDays(today, daysPerPass - 1), t, true)}
        </div>
        <ul>
          <li>
            <I name="calendar" />
            {t("Sirf aapki chuni hui tareekhein", "सिर्फ़ आपकी चुनी हुई तारीख़ें")}
          </li>
          <li>
            <I name="flag" />
            {t("Roke hue khaate alag", "रोके हुए खाते अलग")}
          </li>
          <li>
            <I name="slip" />
            {t("Ek baar mein ek sandesh, pehle jaanchein", "एक बार में एक संदेश, पहले जाँचें")}
          </li>
        </ul>
        <div className="demo-terms">
          <strong>{t("Abhi ₹0", "अभी ₹0")}</strong> · {t("Prastaavit daam", "प्रस्तावित दाम")} ₹{priceINR} /{" "}
          {t("30 din", "३० दिन")}
          <p>
            {t(
              "Koi paisa nahi katega. Demo khud se dobara shuru nahi hoga.",
              "कोई पैसा नहीं कटेगा। डेमो अपने आप दोबारा शुरू नहीं होगा।",
            )}
          </p>
        </div>
        <Notice {...p} />
        <button
          className="primary"
          disabled={p.busy || clock}
          onClick={() => p.save({ type: "activate", reviewed: today }, token)}
        >
          {pass
            ? t("Demo phir shuru karein", "डेमो फिर शुरू करें")
            : t("Demo shuru karein", "डेमो शुरू करें")}
          <I name="arrow" n={17} />
        </button>
        <a className="skip-pass" href="#">
          {t("Muft bahi par jaayein", "मुफ़्त बही पर जाएँ")}
        </a>
        <small>
          {t("Khaate, sudhaar, parchi aur backup muft hain.", "खाते, सुधार, पर्ची और बैकअप मुफ़्त हैं।")}
        </small>
      </div>
    </section>
  );
}

function timing(row: Item, today: string, t: T) {
  if (row.date === today) return t("Aaj", "आज");
  if (row.date) return date(row.date, t, row.date.slice(0, 4) !== today.slice(0, 4));
  const state = row.person.follow?.state;
  if (state === "paused" || state === "dispute") return stateTitle(state, t);
  return state === "promise"
    ? t("Vaada bina tareekh", "बिना तारीख़ का वादा")
    : t("Tareekh tay nahi", "तारीख़ तय नहीं");
}

type ListProps = {
  p: Props;
  today: string;
  hidden: boolean;
  openAccount: (id: string, edit: "note" | "promise" | null) => void;
};
export function Collections({ p, today, hidden, openAccount }: ListProps) {
  const { snap, t } = p;
  const { book } = snap;
  const pass = passFor(snap.passes, book.shopId);
  const active = access(pass, today) === "active";
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [preview, setPreview] = useState("");
  const [info, setInfo] = useState(false);
  const last = useRef<{ top: number; button: HTMLButtonElement } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (hidden) return;
    if (last.current && active) {
      const { top, button } = last.current;
      window.scrollTo(0, top);
      (button.isConnected ? button : title.current)?.focus({ preventScroll: true });
      last.current = null;
    } else window.scrollTo(0, 0);
  }, [hidden, active]);
  if (!pass || !active) return hidden ? null : <PassIntro p={p} today={today} />;
  const expiry = date(addDays(pass.start, daysPerPass - 1), t, true);
  const { counts, rows, amount, through, valid, later, latest } = collections(book, today, filter);
  const group = filter.group;
  const hasLater = group === "scheduled" && later > 0;
  const line = preview ? reminder(book, preview, today, t) : undefined;
  const patch = (change: Partial<Filter>) => setFilter((f) => ({ ...f, ...change }));
  const categories: Record<Group, string> = {
    scheduled: t("Vaade", "वादे"),
    undated: t("Bina tareekh", "बिना तारीख़"),
    held: t("Roke hue", "रोके हुए"),
  };
  const heading = group === "scheduled" ? t("Tay vaade", "तय वादे") : categories[group];
  const label = t("In khaaton ka kul baaki", "इन खातों का कुल बकाया");
  function go(button: HTMLButtonElement, id: string, edit = false) {
    last.current = { top: window.scrollY, button };
    openAccount(id, !edit ? null : group === "held" ? "note" : "promise");
  }
  return (
    <div hidden={hidden}>
      <div className="c-heading between">
        <div>
          <h1 tabIndex={-1} ref={title}>
            {t("Hafte ki vasooli", "हफ़्ते की वसूली")}
          </h1>
          <small>{t(book.shop, sampleHindi(book, book.shop))}</small>
        </div>
        <button className="expiry" onClick={() => setInfo(true)}>
          <I name="clock" n={16} />
          {t("Demo", "डेमो")} · {date(addDays(pass.start, daysPerPass - 1), t)}
        </button>
      </div>
      <div className="c-board">
        <section className="card c-tools">
          <div className="c-summary">
            <CalendarArt />
            <span>{label}</span>
            <strong className={amount >= 10000000 ? "c-wide" : ""}>{money(amount)}</strong>
            <span>
              {rows.length} {t("graahak", "ग्राहक")}
              {group === "scheduled" && valid ? " · " + date(through, t, true) + t(" tak", " तक") : ""}
            </span>
          </div>
          <div className="c-controls">
            <div className="c-groups" role="group" aria-label={t("Soochi", "सूची")}>
              {(["scheduled", "undated", "held"] as const).map((g) => (
                <button key={g} aria-pressed={group === g} onClick={() => patch({ group: g })}>
                  <I name={g === "scheduled" ? "calendar" : g === "undated" ? "clock" : "flag"} n={18} />
                  <span>{categories[g]}</span>
                  <b>{counts[g]}</b>
                </button>
              ))}
            </div>
            {group === "scheduled" && (
              <>
                <div className="toggle alternatives c-horizon">
                  {(["today", "week", "custom"] as const).map((h) => (
                    <button
                      key={h}
                      aria-pressed={filter.horizon === h}
                      onClick={() => patch({ horizon: h, through: filter.through || today })}
                    >
                      {h === "today"
                        ? t("Aaj tak", "आज तक")
                        : h === "week"
                          ? t("7 din", "७ दिन")
                          : t("Tareekh", "तारीख़")}
                    </button>
                  ))}
                </div>
                {filter.horizon === "custom" && (
                  <label>
                    {t("Kab tak", "कब तक")}
                    <input
                      type="date"
                      value={filter.through}
                      onChange={(e) => patch({ through: e.target.value })}
                    />
                  </label>
                )}
              </>
            )}
            <p className="c-help">
              {group === "held"
                ? t("Sawaal ya rok sulajhne tak yaad na dilaayein.", "सवाल या रोक सुलझने तक याद न दिलाएँ।")
                : group === "undated"
                  ? t("Vaada hua hai to uski tareekh chunein.", "वादा हुआ है तो उसकी तारीख़ चुनें।")
                  : t(
                      "Purane vaade bhi shaamil hain. Tareekh aane par hi yaad dila sakte hain.",
                      "पुराने वादे भी शामिल हैं। तारीख़ आने पर ही याद दिला सकते हैं।",
                    )}
            </p>
          </div>
        </section>
        <section className="card c-list">
          <div className="search">
            <I name="search" n={19} />
            <input
              type="search"
              autoComplete="off"
              aria-label={t("Graahak khojein", "ग्राहक खोजें")}
              placeholder={t("Naam ya pehchaan khojein", "नाम या पहचान खोजें")}
              value={filter.query}
              onChange={(e) => patch({ query: e.target.value })}
            />
          </div>
          <div className="between list-title">
            <h2 aria-live="polite">
              {heading} · {rows.length}
            </h2>
            <small>{group === "scheduled" ? t("Pehle purane", "पहले पुराने") : t("Naam se", "नाम से")}</small>
          </div>
          {group === "scheduled" && !valid ? (
            <p role="alert" className="warning">
              {t("Tareekh jaanchein.", "तारीख़ जाँचें।")}
            </p>
          ) : !rows.length ? (
            <div className="empty">
              <I name={filter.query ? "search" : "calendar"} n={28} />
              <h3>
                {filter.query && !hasLater
                  ? t("Is soochi mein naam nahi mila", "इस सूची में नाम नहीं मिला")
                  : group === "held"
                    ? t("Koi khata ruka nahi hai", "कोई खाता रुका नहीं है")
                    : group === "undated"
                      ? t("Koi tareekh baaki nahi", "कोई तारीख़ बाकी नहीं")
                      : t("Is tareekh tak koi vaada nahi", "इस तारीख़ तक कोई वादा नहीं")}
              </h3>
              {hasLater ? null : filter.query ? (
                <button onClick={() => patch({ query: "" })}>{t("Khoj hataayein", "खोज हटाएँ")}</button>
              ) : group === "scheduled" && counts.undated > 0 ? (
                <button onClick={() => patch({ group: "undated" })}>
                  {t("Tareekh tay karein", "तारीख़ तय करें")}
                </button>
              ) : (
                <a href="#">{t("Sabhi khaate", "सभी खाते")}</a>
              )}
            </div>
          ) : (
            rows.map((row) => {
              const { person: a, date: day } = row;
              const status = day ? (day < today ? "late" : day === today ? "now" : "later") : group;
              const due = !!day && day <= today;
              const display = t(a.name, sampleHindi(book, a.name));
              const tag = t(a.label, sampleHindi(book, a.label));
              return (
                <article key={a.id} className={"c-row " + status}>
                  <button className="open-account" onClick={(e) => go(e.currentTarget, a.id)}>
                    <Avatar a={a} />
                    <Person a={{ ...a, name: display, label: tag }} />
                    <b>{money(row.balance)}</b>
                    <I name="arrow" n={16} />
                  </button>
                  <div className="between row-meta">
                    <span className="c-time">
                      <I name={group === "held" ? "flag" : "calendar"} n={15} />
                      {status === "late" ? t("Beet gayi · ", "बीत गई · ") : ""}
                      {timing(row, today, t)}
                    </span>
                    {due ? (
                      <button className="remind" onClick={() => setPreview(a.id)}>
                        <I name="message" n={16} />
                        {t("Yaad dilaayein", "याद दिलाएँ")}
                      </button>
                    ) : (
                      <button className="plan" onClick={(e) => go(e.currentTarget, a.id, true)}>
                        <I name="edit" n={15} />
                        {group === "held"
                          ? t("Note dekhein", "नोट देखें")
                          : day
                            ? t("Badlein", "बदलें")
                            : t("Tareekh chunein", "तारीख़ चुनें")}
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
          {hasLater && (
            <button className="see-later" onClick={() => patch({ horizon: "custom", through: latest })}>
              <I name="calendar" n={17} />
              {t("Aage ke vaade bhi dekhein", "आगे के वादे भी देखें")} · {later}
            </button>
          )}
        </section>
      </div>
      {info && (
        <Sheet title={t("Demo ki jaankari", "डेमो की जानकारी")} p={{ ...p, close: () => setInfo(false) }}>
          <h3>
            {date(pass.start, t, true)} – {expiry}
          </h3>
          <p className="hint">
            {t(
              "Aakhri din ke baad demo ruk jaayega. Koi paisa nahi katega. Naya daur aapki marzi se hi shuru hoga.",
              "आख़िरी दिन के बाद डेमो रुक जाएगा। कोई पैसा नहीं कटेगा। नया दौर आपकी मर्ज़ी से ही शुरू होगा।",
            )}
          </p>
          <p className="hint">
            {t("Bahi, sudhaar, parchi aur backup muft rahenge.", "बही, सुधार, पर्ची और बैकअप मुफ़्त रहेंगे।")}
          </p>
          <button className="primary" onClick={() => setInfo(false)}>
            {t("Theek hai", "ठीक है")}
          </button>
        </Sheet>
      )}
      {line && (
        <Sheet p={{ ...p, close: () => setPreview("") }} title={t("Sandesh jaanchein", "संदेश जाँचें")}>
          <p className="c-message">{line}</p>
          <p className="hint">
            {t(
              "Sirf upar ka sandesh jaayega. Sahi vyakti khud chunein. Sandesh bhejne se hisaab nahi badlega.",
              "सिर्फ़ ऊपर का संदेश जाएगा। सही व्यक्ति ख़ुद चुनें। संदेश भेजने से हिसाब नहीं बदलेगा।",
            )}
          </p>
          <ShareText
            key={line}
            p={{
              ...p,
              verify: async () =>
                (await p.verify()) &&
                access(pass, shopDay()) === "active" &&
                reminder(book, preview, shopDay(), t) === line,
            }}
            text={line}
            message
          />
        </Sheet>
      )}
    </div>
  );
}
