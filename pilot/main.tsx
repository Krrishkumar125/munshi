import { useEffect, useMemo, useRef, useState } from "react";
import { useDisplayLanguage } from "../frontend/src/useDisplayLanguage";
import { Daybook } from "./Daybook";
import { QuickEntry } from "./Capture";
import { DemoMenu } from "./DemoMenu";
import {
  audit,
  history,
  shopDay,
  sampleHindi,
  opening,
  LedgerError,
  type Kind,
  type T,
  type Movement,
} from "../src/pilot/book";
import { openPilot, Recovery, type Pilot, type Snapshot, type Change } from "../src/pilot/storage";
import {
  Logo,
  I,
  Person,
  Avatar,
  Notice,
  money,
  due,
  direction,
  stateTitle,
  date,
  errorMessage,
  type Props,
} from "./ui";
import { Entry, Follow, Add } from "./Entry";
import { Files, Rescue, Statement } from "./Files";
import { Collections, offerEnabled } from "./Collections";
import { directory, findRows, type BalanceGroup } from "../src/pilot/directory";
import { Overview, BalanceTabs } from "./Overview";
import "../frontend/src/assets/type.css";
import "./style.css";
import "./collections.css";
import "./shop.css";
import "./dashboard.css";

type View =
  | "report"
  | "quick"
  | "profile"
  | "add"
  | "files"
  | "note"
  | "promise"
  | "slip"
  | { kind: Kind; old?: Movement; draft?: string }
  | null;
const listRequested = () => offerEnabled && ["#collections", "#collections/account"].includes(location.hash);

export function App({ practice }: { practice: boolean }) {
  const [hi, setHi] = useDisplayLanguage(practice);
  const t: T = (r, h) => (hi ? h : r);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState<unknown>(null);
  const [stale, setStale] = useState(false);
  const [id, select] = useState("");
  const [inside, setInside] = useState(false);
  const [screen, setScreen] = useState<"home" | "list" | "detail">(() => (listRequested() ? "list" : "home"));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<BalanceGroup>("all");
  const index = useMemo(() => snapshot && directory(snapshot.book), [snapshot?.book]);
  const [view, panel] = useState<View>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [cached, setCached] = useState(false);
  const [today, setToday] = useState(shopDay());
  const [limit, setLimit] = useState(12);
  const db = useRef<Pilot>();
  const latest = useRef(0);
  const saving = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLButtonElement | null>(null);
  const scroll = useRef(0);
  const pageTop = useRef(0);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // No customer ID enters browser history. Reload and forward navigation
    // without a selection fall back to a usable list.
    const normalise = () => {
      if (location.hash === "#account")
        window.history.replaceState(null, "", location.pathname + location.search);
      if (offerEnabled && location.hash === "#collections/account")
        window.history.replaceState(null, "", "#collections");
    };
    normalise();
    const navigate = () => {
      normalise();
      setScreen(listRequested() ? "list" : "home");
      setInside(false);
      panel(null);
      if (latest.current) setError(null);
      setNotice("");
      if (last.current && !listRequested()) restoreList();
      else window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    document.documentElement.lang = hi ? "hi" : "hi-Latn";
  }, [hi]);
  useEffect(() => {
    let disposed = false;
    const connect = async () => {
      try {
        const store = await openPilot(() => setStale(true), practice);
        if (disposed) {
          store.close();
          return;
        }
        db.current = store;
        const initial = await store.load(offerEnabled && (practice || listRequested()));
        latest.current = initial.revision;
        setSnapshot(initial);
        select(initial.book.accounts[0]?.id ?? "");
      } catch (e) {
        setError(e);
      }
    };
    void connect();
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.ready.then(() => {
        if (!disposed) setCached(true);
      });
    const update = () => {
      setToday(shopDay());
      setOffline(!navigator.onLine);
    };
    const timer = setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("focus", update);
    return () => {
      disposed = true;
      db.current?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  useEffect(() => {
    // Expire even an open preview at the next Indian calendar boundary.
    const next = Date.parse(today + "T00:00:00+05:30") + 86400000;
    const timer = setTimeout(() => setToday(shopDay()), Math.max(next - Date.now(), 0) + 10);
    return () => clearTimeout(timer);
  }, [today]);
  useEffect(() => {
    if (!snapshot || stale) return;
    // A page restored from the browser's history may miss tab notifications.
    const check = async () => {
      if (saving.current || document.hidden) return;
      const ok = await db.current?.check(snapshot.revision, snapshot.book).catch(() => false);
      if (!ok && !saving.current && latest.current === snapshot.revision) setStale(true);
    };
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [snapshot, stale]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2900);
    return () => clearTimeout(timer);
  }, [notice, snapshot]);
  const toast = notice && !stale && (
    <div role="status" className="toast">
      <I name="check" />
      {notice}
    </div>
  );
  const open = (v: View) => {
    panel(v);
    setError(null);
    setNotice("");
  };
  function restoreList() {
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = scroll.current;
      if (matchMedia("(max-width:760px)").matches) window.scrollTo(0, pageTop.current);
      if (last.current?.isConnected) last.current.focus({ preventScroll: true });
      last.current = null;
    });
  }
  const jump = (next: string, el?: HTMLButtonElement) => {
    if (!el && screen === "home") {
      // A voice result or report row may be outside the current filter.
      setSearch("");
      setFilter("all");
    }
    if (screen === "home" && location.hash !== "#account" && matchMedia("(max-width:760px)").matches) {
      window.history.pushState(null, "", "#account");
    }
    pageTop.current = el ? window.scrollY : 0;
    last.current = el ?? null;
    scroll.current = list.current?.scrollTop ?? 0;
    select(next);
    setInside(true);
    setLimit(12);
    setNotice("");
    if (matchMedia("(max-width:760px)").matches) {
      window.scrollTo(0, 0);
      requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
    }
  };
  const returnList = () => {
    if (screen === "detail" || location.hash === "#account") {
      window.history.back();
      return;
    }
    setInside(false);
    restoreList();
  };
  const header = (
    <header className="mast">
      <div className="brand">
        <Logo />
        <span>Munshi</span>
        <small>{practice ? t("Demo", "डेमो") : t("Pilot", "पायलट")}</small>
      </div>
      {snapshot && !stale && (
        <nav className="sections" aria-label={t("Dukaan", "दुकान")}>
          <a
            href="#"
            className={screen === "list" ? "to-books" : ""}
            aria-current={screen === "home" ? "page" : undefined}
            onClick={(event) => {
              if (screen !== "home") return;
              event.preventDefault();
              if (inside && matchMedia("(max-width:760px)").matches) returnList();
              else {
                setSearch("");
                setFilter("all");
                window.scrollTo(0, 0);
                if (list.current) list.current.scrollTop = 0;
              }
            }}
          >
            <I name="book" /> {t("Khata", "खाता")}
          </a>
          {offerEnabled && (
            <a
              href="#collections"
              className="weekly-entry"
              aria-current={screen !== "home" ? "page" : undefined}
            >
              <I name="calendar" /> {t("Vasooli", "वसूली")}
            </a>
          )}
          <button onClick={() => open("report")}>
            <I name="chart" />
            {t("Report", "रिपोर्ट")}
          </button>
        </nav>
      )}
      <div className="device">
        <I name="safe" n={16} />
        {offline ? t("Offline", "ऑफ़लाइन") : t("Isi device par", "इसी डिवाइस पर")}
      </div>
      <div className="toggle lang">
        <button aria-pressed={!hi} onClick={() => setHi(false)}>
          Hinglish
        </button>
        <button aria-pressed={hi} onClick={() => setHi(true)}>
          हिन्दी
        </button>
      </div>
      <button
        className="backup"
        aria-label={practice ? t("Demo menu", "डेमो मेन्यू") : t("Bahi aur backup", "बही और बैकअप")}
        disabled={!snapshot || stale}
        onClick={() => open("files")}
      >
        <I name={practice ? "menu" : "database"} n={18} />
        <span>{practice ? t("Menu", "मेन्यू") : t("Backup", "बैकअप")}</span>
      </button>
    </header>
  );
  // Do not keep deleted notes, obsolete balances, drafts or a copyable slip
  // on screen while the owner is being asked to reopen the current book.
  if (stale)
    return (
      <main>
        {header}
        <Notice error={errorMessage(new LedgerError("stale"), t)} stale t={t} />
      </main>
    );
  if (!snapshot || !index)
    return (
      <main>
        {header}
        <section className="card blank">
          {error instanceof Recovery ? (
            <Rescue
              error={error}
              t={t}
              verify={async () => {
                const ok = await db.current
                  ?.check(error.revision, error.intact, error.slot)
                  .catch(() => false);
                if (!ok) setStale(true);
                return !!ok;
              }}
            />
          ) : error ? (
            <>
              <p role="alert">{errorMessage(error, t)}</p>
              <p className="hint">
                {t(
                  "Data saaf na karein. Zaroorat par doosre browser mein apni backup file jaanchein.",
                  "डेटा साफ़ न करें। ज़रूरत पर दूसरे ब्राउज़र में अपनी बैकअप फ़ाइल जाँचें।",
                )}
              </p>
              <button onClick={() => location.reload()}>{t("Dobara kholen", "दोबारा खोलें")}</button>
            </>
          ) : (
            <p role="status">{t("Bahi khul rahi hai…", "बही खुल रही है…")}</p>
          )}
        </section>
      </main>
    );
  const snap = snapshot;
  const book = snap.book;
  const { totals: auditData } = index;
  const current = book.accounts.find((a) => a.id === id);
  const romanOrHindi = (s: string) => sampleHindi(book, s);
  const display = (a: (typeof book.accounts)[number]) =>
    hi && book.demo ? { ...a, name: romanOrHindi(a.name), label: romanOrHindi(a.label) } : a;
  const { visible, counts } = findRows(index.rows, search, filter);
  const narrowed = !!search.trim() || filter !== "all";
  const balance = auditData.accounts.find((a) => a.id === id)?.balance ?? 0;
  const rows = history(book, id).reverse();
  const save = async (change: Change, intent: string) => {
    if (stale || saving.current || !db.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await db.current.commit({ change, expected: snap.revision, intent });
      latest.current = result.revision;
      setSnapshot(result);
      setToday(shopDay());
      panel(null);
      if (change.type === "create" || change.type === "profile") {
        setSearch("");
        jump(change.id);
      }
      if (
        change.type === "restore" ||
        change.type === "rollback" ||
        change.type === "erase" ||
        change.type === "reset-demo"
      ) {
        window.history.replaceState(null, "", location.pathname);
        setScreen("home");
        setFilter("all");
        setSearch("");
        setInside(false);
        setLimit(12);
        select(result.book.accounts[0]?.id ?? "");
        if (list.current) list.current.scrollTop = 0;
      }
      if (change.type === "post" || change.type === "correct") {
        const newBalance = audit(result.book).accounts.find((a) => a.id === change.id)!.balance;
        if (
          filter !== "all" &&
          !findRows(directory(result.book).rows, search, filter).visible.some(({ a }) => a.id === change.id)
        ) {
          setFilter("all");
        }
        setNotice(
          (change.type === "post"
            ? t("Entry save hui", "एंट्री सेव हुई")
            : t("Sudhaar save hua", "सुधार सेव हुआ")) +
            " · " +
            due(newBalance, t) +
            " " +
            money(newBalance),
        );
      } else if (change.type === "activate") {
        setNotice(t("Demo shuru hua · Koi charge nahi", "डेमो शुरू हुआ · कोई शुल्क नहीं"));
      } else
        setNotice(
          change.type === "follow"
            ? t("Note badla · rakam wahi hai", "नोट बदला · रकम वही है")
            : t("Bahi update hui", "बही अपडेट हुई"),
        );
    } catch (e) {
      setError(e);
      if (e instanceof LedgerError && ["stale", "duplicate"].includes(e.message)) setStale(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const p: Props = {
    snap,
    t,
    busy,
    stale,
    save,
    verify: async () => {
      const ok = await db.current?.check(snap.revision, book).catch(() => false);
      if (!ok) setStale(true);
      return !!ok;
    },
    close: () => open(null),
    error: error ? errorMessage(error, t) : "",
  };
  const showAccount = current && (inside || !narrowed);
  const follow = current?.follow;
  const renderLedger = () => {
    return (
      <div className="workspace">
        <aside className="card directory">
          <div className="directory-top">
            <div className="between">
              <h2>{t("Graahak", "ग्राहक")}</h2>
              <button className="link" disabled={stale} onClick={() => open("add")}>
                <I name="add" n={17} />
                {t("Naya khata", "नया खाता")}
              </button>
            </div>
            <div className="search">
              <I name="search" n={19} />
              <input
                type="search"
                autoComplete="off"
                aria-label={t("Graahak khojein", "ग्राहक खोजें")}
                placeholder={t("Naam ya pehchaan khojein", "नाम या पहचान खोजें")}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setInside(false);
                  if (list.current) list.current.scrollTop = 0;
                }}
              />
            </div>
            <BalanceTabs
              t={t}
              counts={counts}
              active={filter}
              select={(group) => {
                setFilter(group);
                setInside(false);
                if (list.current) list.current.scrollTop = 0;
              }}
            />
          </div>
          <div className="people" ref={list}>
            {visible.map(({ a, b }) => (
              <button
                className="row"
                aria-current={(showAccount && a.id === id) || undefined}
                key={a.id}
                onClick={(e) => jump(a.id, e.currentTarget)}
              >
                <Avatar a={display(a)} />
                <Person a={display(a)} />
                {a.follow && (
                  <span
                    className={"follow-dot " + a.follow.state}
                    title={stateTitle(a.follow.state, t)}
                    role="img"
                    aria-label={stateTitle(a.follow.state, t)}
                  >
                    <I name="flag" n={14} />
                  </span>
                )}
                <div className={"amount" + (b < 0 ? " green" : "")}>
                  <b>{money(b)}</b>
                  <small>{due(b, t)}</small>
                </div>
                <I name="arrow" n={14} />
              </button>
            ))}
            {!visible.length && (
              <div className="empty">
                <I name="people" n={30} />
                <p>
                  {filter !== "all"
                    ? t("Is chunaav mein koi khata nahi hai.", "इस चयन में कोई खाता नहीं है।")
                    : search
                      ? t("Naam nahi mila", "नाम नहीं मिला")
                      : t("Pehla khata banaayein", "पहला खाता बनाएँ")}
                </p>
                {narrowed && (
                  <button
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                  >
                    {t("Sabhi dikhaayein", "सभी दिखाएँ")}
                  </button>
                )}
                <button onClick={() => open("add")} disabled={stale}>
                  <I name="add" />
                  {t("Khata kholen", "खाता खोलें")}
                </button>
              </div>
            )}
          </div>
        </aside>
        {showAccount ? (
          <section className="card detail" key={id}>
            <div className="account">
              <button ref={back} className="icon back" aria-label={t("Vaapas", "वापस")} onClick={returnList}>
                <I name="back" />
              </button>
              <Avatar a={display(current)} />
              <button
                className="profile"
                title={t("Naam aur pehchaan", "नाम और पहचान")}
                disabled={stale || !current.active}
                onClick={() => open("profile")}
              >
                <Person a={display(current)} />
                <I name="edit" n={15} />
              </button>
              <button className="paper" onClick={() => open("slip")} disabled={stale}>
                <I name="slip" n={18} />
                {t("Parchi", "पर्ची")}
              </button>
            </div>
            <div className="focus">
              <div className="bill">
                <span>
                  {balance > 0
                    ? t("Aapko lene hain", "आपको लेने हैं")
                    : balance < 0
                      ? t("Graahak ka advance", "ग्राहक का अग्रिम जमा")
                      : t("Hisaab saaf", "हिसाब साफ़")}
                </span>
                <h1>{money(balance)}</h1>
              </div>
              <div className="actions">
                <button
                  className="credit"
                  disabled={stale || !current.active}
                  onClick={() => open({ kind: "udhaar" })}
                >
                  <I name="credit" n={22} />
                  {direction("udhaar", t)}
                </button>
                <button
                  className="paid"
                  disabled={stale || !current.active}
                  onClick={() => open({ kind: "payment" })}
                >
                  <I name="paid" n={22} />
                  {direction("payment", t)}
                </button>
              </div>
            </div>
            <button
              className={"private" + (follow ? " flagged" : "")}
              disabled={stale || !current.active}
              onClick={() => open("note")}
            >
              <I name={follow ? "flag" : "note"} n={19} />
              <span>
                {follow
                  ? stateTitle(follow.state, t) + (follow.date ? " · " + date(follow.date, t, true) : "")
                  : t("Vaada ya niji note likhein", "वादा या निजी नोट लिखें")}
              </span>
              <I name="lock" n={15} />
              <I name="arrow" n={15} />
            </button>
            <div className="movement-title between">
              <h2>{t("Len-den", "लेनदेन")}</h2>
              <span>{t("Entry ke baad baaki", "एंट्री के बाद शेष")}</span>
            </div>
            <div className="movements">
              {rows.slice(0, limit).map(({ event: e, earlier, delta, balance: b }) => {
                const kind = e.kind as Kind;
                const prev = earlier.at(-1);
                return (
                  <div key={e.id} className="movement">
                    <div className={"symbol " + (opening(kind) ? "carry" : delta > 0 ? "out" : "in")}>
                      <I name={opening(kind) ? "cash" : delta > 0 ? "credit" : "paid"} n={19} />
                    </div>
                    <div className="caption">
                      <b>{direction(kind, t)}</b>
                      <small>{e.day === today ? t("Aaj", "आज") : date(e.day, t, true)}</small>
                      {prev && (
                        <details>
                          <summary>
                            {t("Sudhaara", "सुधारा")} · {t("pehle", "पहले")} {money(prev.amount)}
                          </summary>
                          {earlier.map((m) => (
                            <small key={m.id}>
                              <s>
                                {direction(m.kind as Kind, t)} {money(m.amount)}
                              </s>
                            </small>
                          ))}
                          <small>
                            {t("Badlaav", "बदलाव")} · {date(shopDay(new Date(e.recorded)), t, true)}
                          </small>
                        </details>
                      )}
                    </div>
                    <div className="amount">
                      <b className={delta < 0 ? "green" : opening(kind) ? "" : "orange"}>
                        {delta > 0 ? "+" : "−"}
                        {money(delta)}
                      </b>
                      <small>
                        {due(b, t)} {money(b)}
                      </small>
                    </div>
                    <button
                      className="icon edit"
                      disabled={stale || !current.active}
                      aria-label={
                        t("Sudhaarein", "सुधारें") + " " + direction(kind, t) + " " + money(e.amount)
                      }
                      onClick={() => open({ kind, old: e })}
                    >
                      <I name="edit" n={16} />
                    </button>
                  </div>
                );
              })}
              {!rows.length && (
                <div className="empty">
                  <I name="slip" n={32} />
                  <p>{t("Abhi koi len-den nahi hai.", "अभी कोई लेनदेन नहीं है।")}</p>
                </div>
              )}
              {limit < rows.length && (
                <button className="ghost" onClick={() => setLimit((n) => n + 20)}>
                  {t("Purani entries", "पुरानी एंट्री")}
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="card detail blank">
            <I name="people" n={44} />
            <h2>{t("Khata chunein", "खाता चुनें")}</h2>
            <p>
              {t(
                "Pehchaan jaanch kar graahak chunein ya naya khata kholen.",
                "पहचान जाँचकर ग्राहक चुनें या नया खाता खोलें।",
              )}
            </p>
          </section>
        )}
      </div>
    );
  };
  return (
    <main className={screen === "detail" ? "inside from-list" : inside ? "inside" : ""}>
      {header}
      {screen !== "home" && (
        <>
          <Collections
            key={book.shopId + ":" + today}
            p={p}
            today={today}
            hidden={screen === "detail"}
            openAccount={(id, edit) => {
              window.history.pushState(null, "", "#collections/account");
              setScreen("detail");
              jump(id);
              window.scrollTo(0, 0);
              open(edit);
              if (!edit) requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
            }}
          />
        </>
      )}
      {screen === "home" && (
        <Overview
          shop={t(book.shop, romanOrHindi(book.shop))}
          due={auditData.due}
          advance={auditData.advance}
          owedBy={auditData.accounts.filter((a) => a.balance > 0).length}
          voice={practice}
          t={t}
          onEntry={() => open("quick")}
        />
      )}
      {screen !== "list" && renderLedger()}
      <footer>
        <span>
          <I name="lock" n={14} />
          {practice
            ? t("Demo · Sirf kalpanik hisaab", "डेमो · सिर्फ़ काल्पनिक हिसाब")
            : t("Pilot · Sirf kalpanik hisaab rakhein", "पायलट · सिर्फ़ काल्पनिक हिसाब रखें")}
        </span>
        <span>
          {!cached
            ? t("Offline copy taiyaar nahi", "ऑफ़लाइन कॉपी तैयार नहीं")
            : t("Offline bhi chalega", "ऑफ़लाइन भी चलेगा")}
        </span>
      </footer>
      {toast}
      {view === "add" && (
        <Add p={p} initial={visible.length || search.trim().length > 60 ? "" : search.trim()} />
      )}
      {current && view === "profile" && <Add p={p} initial={current.name} existing={current} />}
      {view === "files" && (practice ? <DemoMenu p={p} /> : <Files p={p} />)}
      {view === "report" && (
        <Daybook
          p={p}
          today={today}
          account={(next) => {
            open(null);
            if (screen === "list") {
              window.history.pushState(null, "", "#collections/account");
              setScreen("detail");
            }
            jump(next);
          }}
        />
      )}
      {view === "quick" && (
        <QuickEntry
          p={p}
          voice={practice}
          today={today}
          show={(next) => {
            open(null);
            jump(next);
          }}
          review={(next, kind, draft) => {
            jump(next);
            open({ kind, draft });
          }}
        />
      )}
      {current && (view === "note" || view === "promise") && (
        <Follow p={p} a={display(current)} schedule={view === "promise"} />
      )}
      {current && view === "slip" && <Statement p={p} a={current} today={today} />}
      {current && view && typeof view === "object" && (
        <Entry
          p={p}
          a={display(current)}
          initial={view.kind}
          balance={balance}
          old={view.old}
          draft={view.draft}
        />
      )}
    </main>
  );
}
