import { useEffect, useRef, useState } from "react";
import { balanceOf, balances, formatINR, norm, type Ledger, type Proposal } from "../../../src/core/index.js";
import { readSnapshot, writeSnapshot } from "../storage";
import { useDisplayLanguage } from "../useDisplayLanguage";
import { confirm, counterKey, newCustomer, period, practiceBook, trials } from "./model";
import { Icon, Logo } from "./Art";
import { EntryPad } from "./EntryPad";
import "./counter.css";

import { Avatar, Sheet, Breakdown, type Translate } from "./Shared";

const hindiName = (name: string, aliases: string[], hi: boolean) =>
  (hi && aliases.find((n) => /[\u0900-\u097F]/.test(n))) || name;
type Panel = "reset" | "new" | "slip" | null;
export function Counter() {
  const [initial] = useState(() => readSnapshot(counterKey));
  const snapshot = useRef(initial);
  const [book, setBook] = useState(() => initial.ledger ?? practiceBook());
  const [id, setId] = useState(book.customers[0]?.id);
  const [inside, setInside] = useState(false);
  const [hi, setHi] = useDisplayLanguage(true);
  const [error, setError] = useState<"stale" | "save" | "read" | null>(initial.error ? "read" : null);
  const [notice, setNotice] = useState(0);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [trial, setTrial] = useState<keyof typeof trials>("A");
  const [days, setDays] = useState<1 | 7>(1);
  const [revision, setRevision] = useState(0);
  const [today, setToday] = useState(() => new Date());
  const list = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const scrollPage = useRef(0);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const t: Translate = (roman, hindi) => (hi ? hindi : roman);
  // Recent first at the start of each session. Keep rows anchored through edits and returns.
  const [order, setOrder] = useState(() =>
    balances(book)
      .sort((a, b) => (b.lastEntryAt || "").localeCompare(a.lastEntryAt || ""))
      .map((p) => p.customerId),
  );
  const positions = new Map(order.map((id, i) => [id, i]));
  const people = balances(book).sort(
    (a, b) => (positions.get(a.customerId) ?? -1) - (positions.get(b.customerId) ?? -1),
  );
  const total = people.reduce((sum, person) => sum + Math.max(0, person.balancePaise), 0);
  const choosing = !!search.trim() && !inside;
  const customer = book.customers.find((c) => c.id === id);
  const current = customer ? hindiName(customer.name, customer.aliases, hi) : "";
  const due = customer ? balanceOf(book, id) : 0;
  const byId = new Map(book.customers.map((c) => [c.id, c]));
  const visible = people.filter((row) =>
    [row.name, ...byId.get(row.customerId)!.aliases].some((s) => norm(s).includes(norm(search.trim()))),
  );
  const label = (value: number) =>
    value < 0 ? t("Advance", "अग्रिम जमा") : value ? t("Baaki", "बकाया") : t("Hisaab saaf", "हिसाब साफ़");

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === counterKey) {
        setError("stale");
        setNotice(0);
      }
    };
    const timer = setInterval(() => setToday(new Date()), 60_000);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(0), 2600);
    return () => clearTimeout(timer);
  }, [notice, book]);

  const write = (next: Ledger, reset = false) => {
    try {
      snapshot.current = writeSnapshot(next, snapshot.current, reset, counterKey);
      setBook(next);
      setError(null);
      setToday(new Date());
      return true;
    } catch {
      setError(readSnapshot(counterKey).raw !== snapshot.current.raw ? "stale" : "save");
      setNotice(0);
      return false;
    }
  };
  const open = (next: string, button?: HTMLButtonElement) => {
    scroll.current = list.current?.scrollTop ?? 0;
    scrollPage.current = window.scrollY;
    trigger.current = button || null;
    setId(next);
    setInside(true);
    setNotice(0);
    setPanel(null);
    if (matchMedia("(max-width: 760px)").matches) {
      window.scrollTo(0, 0);
      requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
    }
  };
  const goBack = () => {
    setInside(false);
    setNotice(0);
    setRevision((v) => v + 1);
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = scroll.current;
      if (matchMedia("(max-width: 760px)").matches) window.scrollTo(0, scrollPage.current);
      trigger.current?.focus({ preventScroll: true });
    });
  };
  const save = (proposal: Proposal, repeatAcknowledged: boolean) => {
    if (
      error === "stale" ||
      error === "read" ||
      proposal.customerId !== id ||
      (snapshot.current.ledger && snapshot.current.ledger !== book)
    )
      return false;
    try {
      if (!write(confirm(book, proposal, new Date(), repeatAcknowledged))) return false;
      setNotice(proposal.amountPaise);
      return true;
    } catch {
      setError("stale");
      return false;
    }
  };
  const errorText =
    error === "stale"
      ? t("Doosre tab mein badlaav hua. Dobara kholen.", "दूसरे टैब में बदलाव हुआ। दोबारा खोलें।")
      : error === "read"
        ? t(
            "Practice khata nahi khula. Dobara kholen ya reset karein.",
            "अभ्यास खाता नहीं खुला। दोबारा खोलें या रीसेट करें।",
          )
        : t("Save nahi hua. Phone ki storage jaanchein.", "सेव नहीं हुआ। फ़ोन में खाली जगह जाँचें।");
  const close = () => setPanel(null);
  const views = (
    <div className="k-switch" role="group" aria-label={t("Bhasha", "भाषा")}>
      <button aria-pressed={!hi} onClick={() => setHi(false)}>
        Hinglish
      </button>
      <button aria-pressed={hi} onClick={() => setHi(true)}>
        हिन्दी
      </button>
    </div>
  );

  return (
    <div className={"counter" + (inside ? " k-inside" : "")} lang={hi ? "hi" : "hi-Latn"}>
      <header className="k-head">
        <div className="k-brand">
          <Logo />
          <h1>Munshi</h1>
        </div>
        <div className="k-demo">
          <span />
          {t("Practice khata", "अभ्यास खाता")}
        </div>
        {views}
        <button
          className="k-icon k-reset"
          title={t("Reset practice", "अभ्यास रीसेट करें")}
          aria-label={t("Reset practice", "अभ्यास रीसेट करें")}
          onClick={() => {
            setTrial("A");
            setPanel("reset");
          }}
        >
          <Icon name="refresh" size={18} />
        </button>
      </header>
      {error && (
        <div className="k-error" role="alert">
          {errorText} <button onClick={() => location.reload()}>{t("Reload", "दोबारा खोलें")}</button>
        </div>
      )}
      <main className="k-work">
        <section className="k-directory">
          <div className={total > 999999 ? "k-hero k-large" : "k-hero"}>
            <div className="k-shop">
              <Icon name="shop" size={17} /> {t(book.shopName, "शर्मा किराना")}
            </div>
            <div className="k-label">{t("Kul baaki", "कुल बकाया")}</div>
            <strong>{formatINR(total)}</strong>
            <div className="k-owing">
              {people.filter((p) => p.balancePaise > 0).length}{" "}
              {t("graahakon se lena hai", "ग्राहकों से लेना है")}
            </div>
          </div>
          <a className="k-shop-demo" href="./dukaan.html">
            <Icon name="shop" size={19} />
            <span>
              <b>{t("Dukaan demo", "दुकान डेमो")}</b>
              <small>{t("Alag bahi · Vasooli aur report", "अलग बही · वसूली और रिपोर्ट")}</small>
            </span>
            <Icon name="arrow" size={16} />
          </a>
          <div className="k-directoryBody">
            <div className="k-line">
              <h2>{t("Graahak", "ग्राहक")}</h2>
              <button
                className="k-link"
                onClick={() => {
                  setPanel("new");
                  setNewName(search);
                  setNameError(false);
                }}
              >
                <Icon name="add" size={18} />
                {t("Naya khata", "नया खाता")}
              </button>
            </div>
            <div className="k-search">
              <Icon name="search" />
              <input
                type="search"
                placeholder={t("Naam se khojein", "नाम से खोजें")}
                value={search}
                aria-label={t("Naam se khojein", "नाम से खोजें")}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setInside(false);
                  if (list.current) list.current.scrollTop = 0;
                }}
              />
            </div>
          </div>
          <div ref={list} className="k-list">
            {visible.map((p) => {
              const c = byId.get(p.customerId)!;
              const alias = hindiName(c.name, c.aliases, hi);
              return (
                <button
                  className="k-row"
                  key={c.id}
                  aria-current={(!choosing && id === c.id) || undefined}
                  onClick={(e) => open(c.id, e.currentTarget)}
                >
                  <Avatar name={alias} id={c.id} />
                  <span className="k-person">
                    {alias}
                    <small>
                      {c.aliases.length ? (hi ? c.name : c.aliases[0]) : t("Naya khata", "नया खाता")}
                    </small>
                  </span>
                  <span className="k-owed">
                    {formatINR(Math.abs(p.balancePaise))}
                    <small>{label(p.balancePaise)}</small>
                  </span>
                  <Icon name="arrow" size={16} />
                </button>
              );
            })}
            {!visible.length && (
              <p className="k-empty">
                {t("Naam nahi mila. Naya khata khol sakte hain.", "नाम नहीं मिला। नया खाता खोल सकते हैं।")}
              </p>
            )}
          </div>
        </section>
        {choosing && (
          <section className="k-detail k-choose" role="status">
            <Icon name="people" size={40} />
            <h2>
              {visible.length ? t("Khata chunein", "खाता चुनें") : t("Naam nahi mila", "नाम नहीं मिला")}
            </h2>
            <p>
              {visible.length
                ? t("Naam aur pehchaan dekhkar graahak chunein.", "नाम और पहचान देखकर ग्राहक चुनें।")
                : t("Naam jaanchein ya naya khata kholen.", "नाम जाँचें या नया खाता खोलें।")}
            </p>
          </section>
        )}
        {customer && (
          <section className="k-detail" hidden={choosing}>
            <div className="k-customer">
              <button ref={back} className="k-icon k-back" aria-label={t("Vaapas", "वापस")} onClick={goBack}>
                <Icon name="back" />
              </button>
              <Avatar name={current} id={id} />
              <div className="k-name">
                <h2>{current}</h2>
                <span>
                  {label(due)} <b>{formatINR(Math.abs(due))}</b>
                </span>
              </div>
              <button
                className="k-statement"
                onClick={() => {
                  setDays(1);
                  setPanel("slip");
                }}
              >
                <Icon name="slip" size={18} />
                {t("Parchi", "पर्ची")}
              </button>
            </div>
            {notice > 0 && (
              <div className="k-saved" role="status">
                <Icon name="check" size={17} />
                {formatINR(notice)} {t("save hua", "सेव हुआ")}
              </div>
            )}
            <div className="k-body">
              <EntryPad
                key={id + "-" + revision}
                {...{ t, book, id, current, save }}
                error={error ? errorText : ""}
                blocked={error === "stale" || error === "read"}
              />
              <aside className="k-aside">
                <div className="k-paper">
                  <div className="k-line">
                    <h3>{t("Aaj ka hisaab", "आज का हिसाब")}</h3>
                    <span>
                      {today.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                  <Breakdown data={period(book, id, today, 1)} t={t} />
                </div>
                <h3 className="k-history">
                  <Icon name="clock" size={17} />
                  {t("Pichhli entries", "पिछली एंट्री")}
                </h3>
                {book.entries
                  .filter((e) => e.customerId === id)
                  .slice(-3)
                  .reverse()
                  .map((e) => {
                    const sale = e.direction === "udhaar";
                    const at = new Date(e.createdAt);
                    return (
                      <div key={e.id} className="k-move">
                        <span className={sale ? "k-out" : "k-in"}>
                          <Icon name={sale ? "credit" : "paid"} size={17} />
                        </span>
                        <div>
                          {sale ? t("Udhaar diya", "उधार दिया") : t("Paise mile", "पैसे मिले")}
                          <small>
                            {at.toLocaleString(hi ? "hi-IN" : "en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </small>
                        </div>
                        <b>
                          {sale ? "+" : "−"}
                          {formatINR(e.amountPaise)}
                        </b>
                      </div>
                    );
                  })}
              </aside>
            </div>
          </section>
        )}
      </main>
      <footer className="k-footer">
        <span>
          {t("Sirf abhyas ke liye · Kalpanik naam aur rakam", "सिर्फ़ अभ्यास के लिए · काल्पनिक नाम और रकम")}
        </span>
        <a href="#classic">{t("Classic Munshi", "क्लासिक मुंशी")} ↗</a>
      </footer>
      {panel === "new" && (
        <Sheet title={t("Naya practice khata", "नया अभ्यास खाता")} onClose={close} t={t}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const next = newCustomer(book, newName, new Date());
              if (!next) {
                setNameError(true);
                return;
              }
              if (write(next.book)) {
                setOrder([next.customer.id, ...order]);
                setSearch("");
                if (list.current) list.current.scrollTop = 0;
                open(next.customer.id);
              }
            }}
          >
            <label>
              {t("Kalpanik naam aur pehchaan", "काल्पनिक नाम और पहचान")}
              <input
                autoFocus
                required
                maxLength={40}
                placeholder={t("Jaise Ramesh Bazaar", "जैसे रमेश बाज़ार")}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setNameError(false);
                }}
              />
            </label>
            {nameError && (
              <p role="alert">
                {t(
                  "Alag naam likhein. Sirf akshar aur pehchaan daalein.",
                  "अलग नाम लिखें। सिर्फ़ अक्षर और पहचान डालें।",
                )}
              </p>
            )}
            {error && <p role="alert">{errorText}</p>}
            <button className="k-primary" type="submit">
              {t("Khata kholen", "खाता खोलें")}
            </button>
          </form>
        </Sheet>
      )}
      {panel === "slip" && customer && (
        <Sheet title={t("Hisaab ki parchi", "हिसाब की पर्ची")} onClose={close} t={t}>
          <h3>{current}</h3>
          <div className="k-switch">
            <button aria-pressed={days === 1} onClick={() => setDays(1)}>
              {t("Aaj", "आज")}
            </button>
            <button aria-pressed={days === 7} onClick={() => setDays(7)}>
              {t("Pichhle 7 din", "पिछले ७ दिन")}
            </button>
          </div>
          <Breakdown data={period(book, id, today, days)} t={t} />
          <button className="k-primary" onClick={close}>
            {t("Theek hai", "ठीक है")}
          </button>
        </Sheet>
      )}
      {panel === "reset" && (
        <Sheet title={t("Practice reset karein?", "अभ्यास रीसेट करें?")} onClose={close} t={t}>
          <p>
            {t(
              "Sirf practice ke badlaav hatenge. Classic khata alag hai.",
              "सिर्फ़ अभ्यास के बदलाव हटेंगे। क्लासिक खाता अलग है।",
            )}
          </p>
          <p>{t("Ramesh Station ka shuruaati baaki", "रमेश स्टेशन का शुरुआती बकाया")}</p>
          <div className="k-switch">
            {(["A", "B", "C"] as const).map((key) => (
              <button key={key} aria-pressed={trial === key} onClick={() => setTrial(key)}>
                {key} · ₹{trials[key]}
              </button>
            ))}
          </div>
          {error && <p role="alert">{errorText}</p>}
          <button
            className="k-primary"
            onClick={() => {
              const fresh = practiceBook(new Date(), trial);
              if (write(fresh, true)) {
                setOrder(fresh.customers.map((c) => c.id));
                setRevision((v) => v + 1);
                setId(fresh.customers[0].id);
                setInside(false);
                close();
                setNotice(0);
                setSearch("");
              }
            }}
          >
            {t("Haan, reset karein", "हाँ, रीसेट करें")}
          </button>
        </Sheet>
      )}
    </div>
  );
}
