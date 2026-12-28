import { useRef, useState } from "react";
import { makeId } from "../src/core/ledger";
import {
  audit,
  addDays,
  dayValid,
  emptyBook,
  period,
  shopDay,
  slip,
  requireValue,
  type Account,
  type Book,
} from "../src/pilot/book";
import { backup, stage, maxBytes } from "../src/pilot/backup";
import { I, Sheet, money, due, errorMessage, type Props } from "./ui";

export function Statement({ p, a, today }: { p: Props; a: Account; today: string }) {
  const {
    t,
    snap: { book },
  } = p;
  const [range, setRange] = useState(7);
  const [start, setStart] = useState(addDays(today, -6));
  const [end, setEnd] = useState(today);
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState(false);
  const from = range ? addDays(today, 1 - range) : start,
    to = range ? today : end;
  const valid = dayValid(from) && dayValid(to) && from <= to && to <= today;
  const data = valid ? period(book, a.id, from, to) : null;
  const text = valid ? slip(book, a.id, from, to, t) : "";
  const reset = () => {
    setStatus("");
    setFallback(false);
  };
  const copy = async () => {
    reset();
    try {
      await navigator.clipboard.writeText(text);
      setStatus(t("Parchi copy hui.", "पर्ची कॉपी हुई।"));
    } catch {
      setFallback(true);
      setStatus(t("Neeche se text chunein aur copy karein.", "नीचे से टेक्स्ट चुनें और कॉपी करें।"));
    }
  };
  const share = async () => {
    reset();
    try {
      await navigator.share({ text });
      setStatus(t("Share menu band hua.", "शेयर मेन्यू बंद हुआ।"));
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") setStatus(t("Share radd hua.", "शेयर रद्द हुआ।"));
      else {
        setFallback(true);
        setStatus(t("Share nahi hua. Text copy karein.", "शेयर नहीं हुआ। टेक्स्ट कॉपी करें।"));
      }
    }
  };
  return (
    <Sheet p={p} title={t("Hisaab ki parchi", "हिसाब की पर्ची")}>
      <div className="toggle alternatives">
        {[
          [1, t("Aaj", "आज")],
          [7, t("7 din", "७ दिन")],
          [0, t("Tareekh chunein", "तारीख़ चुनें")],
        ].map(([n, s]) => (
          <button
            key={n}
            aria-pressed={range === n}
            onClick={() => {
              reset();
              setRange(Number(n));
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {!range && (
        <div className="dates">
          <label>
            {t("Kab se", "कब से")}
            <input
              type="date"
              value={start}
              max={today}
              onChange={(e) => {
                reset();
                setStart(e.target.value);
              }}
            />
          </label>
          <label>
            {t("Kab tak", "कब तक")}
            <input
              type="date"
              value={end}
              max={today}
              onChange={(e) => {
                reset();
                setEnd(e.target.value);
              }}
            />
          </label>
        </div>
      )}
      {data ? (
        <>
          <section className="ticket slip" aria-label={t("Parchi", "पर्ची")}>
            <h3>{text.split("\n")[0]}</h3>
            <small>
              {from} – {to}
            </small>
            <div>
              <span>
                {t("Pehle", "पहले")} · {due(data.start, t)}
              </span>
              <b>{money(data.start)}</b>
            </div>
            <div>
              <span>{t("Naya udhaar", "नया उधार")}</span>
              <b>+ {money(data.credit)}</b>
            </div>
            <div>
              <span>{t("Paise mile", "पैसे मिले")}</span>
              <b>− {money(data.paid)}</b>
            </div>
            <div>
              <strong>
                {t("Ab", "अब")} · {due(data.end, t)}
              </strong>
              <strong>{money(data.end)}</strong>
            </div>
          </section>
          <p className="hint">
            {t(
              "Niji pehchaan aur note nahi dikhenge. Sahi vyakti khud chunein.",
              "निजी पहचान और नोट नहीं दिखेंगे। सही व्यक्ति ख़ुद चुनें।",
            )}
          </p>
          <div className="actions">
            <button disabled={p.stale} className="primary" onClick={copy}>
              <I name="copy" />
              {t("Copy karein", "कॉपी करें")}
            </button>
            {typeof navigator.share === "function" && (
              <button disabled={p.stale} onClick={share}>
                <I name="share" />
                {t("Share menu", "शेयर मेन्यू")}
              </button>
            )}
          </div>
          {status && <p role="status">{status}</p>}
          {fallback && (
            <textarea
              readOnly
              aria-label={t("Parchi ka text", "पर्ची का टेक्स्ट")}
              rows={7}
              onFocus={(e) => e.currentTarget.select()}
              value={text}
            />
          )}
        </>
      ) : (
        <p role="alert" className="warning">
          {t("Aaj tak ki sahi tareekh chunein.", "आज तक की सही तारीख़ चुनें।")}
        </p>
      )}
    </Sheet>
  );
}

type Page = "files" | "restore" | "rollback" | "start" | "erase";
export function Files({ p }: { p: Props }) {
  const { snap, t } = p;
  const [page, setPage] = useState<Page>("files");
  const [candidate, setCandidate] = useState<Awaited<ReturnType<typeof stage>>>();
  const [name, setName] = useState("");
  const [ack, setAck] = useState(false);
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const current = audit(snap.book);
  const next: Book | undefined =
    page === "restore" ? candidate?.book : page === "rollback" ? snap.prior : undefined;
  const totals = next ? audit(next) : undefined;
  const blocked = p.stale || p.busy || loading;
  const go = (v: Page) => {
    setPage(v);
    setAck(false);
    setMsg("");
    setFailure("");
    setToken(makeId("book"));
  };
  async function select(f: File) {
    setLoading(true);
    setFailure("");
    setMsg("");
    try {
      requireValue(f.size <= maxBytes, "size");
      const checked = await stage(await f.text());
      setCandidate(checked);
      go("restore");
    } catch (e) {
      setFailure(errorMessage(e, t));
    } finally {
      setLoading(false);
    }
  }
  async function download() {
    setLoading(true);
    setFailure("");
    setMsg("");
    try {
      const contents = await backup(snap.book);
      const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "munshi-" + shopDay() + "-v2.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMsg(
        t("Downloads mein file jaanchein. Ise niji rakhein.", "डाउनलोड में फ़ाइल जाँचें। इसे निजी रखें।"),
      );
    } catch (e) {
      setFailure(errorMessage(e, t));
    } finally {
      setLoading(false);
    }
  }
  const titles = {
    files: t("Bahi aur backup", "बही और बैकअप"),
    restore: t("Backup jaanchein", "बैकअप जाँचें"),
    rollback: t("Pichhli bahi", "पिछली बही"),
    erase: t("Bahi mitaayein", "बही मिटाएँ"),
    start: t("Nayi bahi", "नई बही"),
  };
  return (
    <Sheet p={p} title={titles[page]}>
      {page === "files" ? (
        <>
          <div className="file-summary">
            <I name="database" n={26} />
            <div>
              <strong>{snap.book.shop}</strong>
              <small>
                {current.customers} {t("graahak", "ग्राहक")} · {current.events} {t("records", "रिकॉर्ड")}
              </small>
            </div>
          </div>
          <p className="hint">
            {t(
              "Bahi isi browser mein hai. Data saaf karne ya phone badalne se pehle file rakhein. Backup mein niji note bhi honge.",
              "बही इसी ब्राउज़र में है। डेटा साफ़ करने या फ़ोन बदलने से पहले फ़ाइल रखें। बैकअप में निजी नोट भी होंगे।",
            )}
          </p>
          <button className="primary" disabled={blocked} onClick={download}>
            <I name="download" />
            {t("Backup download karein", "बैकअप डाउनलोड करें")}
          </button>
          {msg && <p role="status">{msg}</p>}
          <input
            type="file"
            ref={file}
            aria-label={t("Backup file", "बैकअप फ़ाइल")}
            hidden
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void select(f);
            }}
          />
          <button className="line-btn" disabled={blocked} onClick={() => file.current?.click()}>
            <I name="upload" />
            {loading ? t("Rukiye…", "रुकिए…") : t("File se restore karein", "फ़ाइल से रीस्टोर करें")}
            <I name="arrow" n={16} />
          </button>
          {failure && (
            <p role="alert" className="warning">
              {failure}
            </p>
          )}
          {snap.prior && (
            <button className="line-btn" disabled={blocked} onClick={() => go("rollback")}>
              <I name="refresh" />
              {t("Pichhli bahi lautaayein", "पिछली बही लौटाएँ")}
              <I name="arrow" n={16} />
            </button>
          )}
          <button className="line-btn" disabled={blocked} onClick={() => go("start")}>
            <I name="add" />
            {titles.start}
            <I name="arrow" n={16} />
          </button>
          <button className="ghost bad" disabled={blocked} onClick={() => go("erase")}>
            {titles.erase}
          </button>
        </>
      ) : (
        <>
          {totals && next && (
            <>
              <strong>{next.shop}</strong>
              <p className="hint">
                {page === "restore" ? "v" + candidate?.source + " · " : ""}
                {totals.customers} {t("graahak", "ग्राहक")} · {totals.events} {t("records", "रिकॉर्ड")}
              </p>
              <div className="ticket">
                <div>
                  <span>{t("Kul baaki", "कुल बकाया")}</span>
                  <b>{money(totals.due)}</b>
                </div>
                <div>
                  <span>{t("Kul advance", "कुल अग्रिम")}</span>
                  <b>{money(totals.advance)}</b>
                </div>
              </div>
              <div className="compare" tabIndex={0}>
                {totals.accounts.map((row, i) => (
                  <div className="between" key={row.id}>
                    <div>
                      {next.accounts[i].name} {next.accounts[i].label}
                      <small>
                        {row.count} {t("records", "रिकॉर्ड")}
                      </small>
                    </div>
                    <b>
                      {due(row.balance, t)} {money(row.balance)}
                    </b>
                  </div>
                ))}
              </div>
              {candidate?.source === 1 && page === "restore" && (
                <p className="hint">
                  {t(
                    "Purane naam aur len-den hi aayenge. Niji notes, awaaz aur settings nahi.",
                    "पुराने नाम और लेनदेन ही आएँगे। निजी नोट, आवाज़ और सेटिंग नहीं।",
                  )}
                </p>
              )}
            </>
          )}
          {page === "start" && (
            <label>
              {t("Kalpanik dukaan ka naam", "काल्पनिक दुकान का नाम")}
              <input
                maxLength={80}
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          {page === "erase" ? (
            <p className="warning">
              {t(
                "Is browser se maujooda aur pichhli bahi, naam aur notes mit jaayenge. Download ki gayi files alag rahengi.",
                "इस ब्राउज़र से मौजूदा और पिछली बही, नाम और नोट मिट जाएँगे। डाउनलोड की गई फ़ाइलें अलग रहेंगी।",
              )}
            </p>
          ) : (
            <p className="hint">
              {t("Abhi ki bahi", "अभी की बही")} · {snap.book.shop} · {money(current.due)}{" "}
              {t("baaki", "बकाया")}
              <br />
              {t(
                "Yeh pichhli bahi ke roop mein rahegi. Sirf ek pichhli copy rakhi jaati hai.",
                "यह पिछली बही के रूप में रहेगी। सिर्फ़ एक पिछली कॉपी रखी जाती है।",
              )}
            </p>
          )}
          <label className="ack">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            {page === "erase"
              ? t("Main dono copies mitana chahta hoon.", "दोनों कॉपी मिटाने की पुष्टि करता हूँ।")
              : t("Maine jaanch liya hai. Bahi badlein.", "मैंने जाँच लिया है। बही बदलें।")}
          </label>
          <button
            className={"primary" + (page === "erase" ? " danger" : "")}
            disabled={!ack || blocked || (page === "start" && !name.trim())}
            onClick={() => {
              if (page === "erase" || page === "rollback") return p.save({ type: page }, token);
              return p.save({ type: "restore", book: next ?? emptyBook(name) }, token);
            }}
          >
            {page === "erase"
              ? t("Hamesha ke liye mitaayein", "हमेशा के लिए मिटाएँ")
              : t("Bahi badlein", "बही बदलें")}
          </button>
          <button className="ghost" disabled={p.busy} onClick={() => go("files")}>
            {t("Vaapas", "वापस")}
          </button>
        </>
      )}
    </Sheet>
  );
}
