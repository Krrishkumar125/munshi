import { useEffect, useRef, useState } from "react";
import { Speak } from "./Receipt";
import { addDays, sampleHindi } from "../src/pilot/book";
import { counted, daybook, daybookCsv, reconcile } from "../src/pilot/report";
import { Sheet, Person, I, date, money, due, type Props } from "./ui";

function Matching({ p, paid }: { p: Props; paid: number }) {
  const { t } = p;
  const [cash, setCash] = useState("");
  const [bank, setBank] = useState("");
  const check = reconcile(cash, bank, paid);
  const invalid = !!((cash && counted(cash) === null) || (bank && counted(bank) === null));
  return (
    <section className="counted">
      <h3>{t("Paise milaayein", "पैसे मिलाएँ")}</h3>
      <p>
        {t(
          "Sirf udhaar ki vasooli jodein. Nahi mila to 0 likhein. Bahi nahi badlegi.",
          "सिर्फ़ उधार की वसूली जोड़ें। नहीं मिला तो ० लिखें। बही नहीं बदलेगी।",
        )}
      </p>
      <div className="dates">
        <label>
          {t("Nakad ₹", "नकद ₹")}
          <input
            inputMode="decimal"
            placeholder="0"
            autoComplete="off"
            value={cash}
            onChange={(e) => setCash(e.target.value)}
          />
        </label>
        <label>
          {t("UPI / bank ₹", "यूपीआई / बैंक ₹")}
          <input
            inputMode="decimal"
            placeholder="0"
            autoComplete="off"
            value={bank}
            onChange={(e) => setBank(e.target.value)}
          />
        </label>
      </div>
      {invalid ? (
        <p role="alert" className="warning">
          {t("Sahi rakam likhein.", "सही रकम लिखें।")}
        </p>
      ) : (
        check && (
          <div role="status" className={check.difference ? "gap-result" : "match-result"}>
            <I name={check.difference ? "flag" : "check"} />
            <span>
              {check.difference === 0
                ? t("Mil gaya", "मिल गया")
                : money(check.difference) +
                  (check.difference < 0 ? t(" kam mile", " कम मिले") : t(" zyada mile", " ज़्यादा मिले"))}
              <small>
                {t("Gine hue", "गिने हुए")} {money(check.sum)} · {t("Bahi mein", "बही में")} {money(paid)}
              </small>
            </span>
          </div>
        )
      )}
    </section>
  );
}

export function Daybook({ p, today, account }: { p: Props; today: string; account: (id: string) => void }) {
  const {
    t,
    snap: { book },
  } = p;
  const [range, setRange] = useState(1);
  const [all, setAll] = useState(false);
  const [error, setError] = useState(false);
  const [limit, more] = useState(15);
  const end = range === -1 ? addDays(today, -1) : today;
  const start = addDays(end, 1 - Math.abs(range));
  const report = daybook(book, start, end);
  const rows = report.rows.map((r, i) => ({ r, i })).filter(({ r }) => all || r.count > 0);
  const stamp = start === end ? date(end, t, true) : date(start, t, true) + " – " + date(end, t, true);
  const downloadId = useRef(0);
  useEffect(
    () => () => {
      downloadId.current++;
    },
    [start, end],
  );
  async function download() {
    const id = ++downloadId.current;
    setError(false);
    try {
      if (!(await p.verify()) || id !== downloadId.current) return;
      const blob = new Blob([daybookCsv(report)], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "munshi-" + start + "-" + end + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError(true);
    }
  }
  return (
    <Sheet p={p} title={t("Dukaan ka hisaab", "दुकान का हिसाब")}>
      <div className="toggle alternatives period-tabs">
        {[
          [1, t("Aaj", "आज")],
          [-1, t("Kal", "कल")],
          [7, t("7 din", "७ दिन")],
          [30, t("30 din", "३० दिन")],
        ].map(([n, label]) => (
          <button
            key={n}
            aria-pressed={n === range}
            onClick={() => {
              setRange(Number(n));
              setAll(false);
              more(15);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="daily-total">
        <div className="between">
          <span>{stamp}</span>
          <span>
            {report.count} {t(report.count === 1 ? "entry" : "entries", "एंट्री")}
          </span>
        </div>
        <div className="daily-sums">
          <div>
            <I name="credit" n={17} />
            {t("Naya udhaar", "नया उधार")}
            <b>{money(report.credit)}</b>
          </div>
          <div>
            <I name="paid" n={17} />
            {t("Paise mile", "पैसे मिले")}
            <b>{money(report.paid)}</b>
          </div>
        </div>
      </div>
      <details className="closing">
        <summary>
          {t("Ant mein baaki", "अंत में बकाया")} <b>{money(report.due)}</b>
        </summary>
        <p className="between">
          {t("Shuruaati baaki", "शुरुआती बकाया")} <b>{money(report.openingDue)}</b>
        </p>
        <p className="between">
          {t("Shuruaati advance", "शुरुआती अग्रिम")} <b>{money(report.openingAdvance)}</b>
        </p>
        <p className="between">
          {t("Ant mein advance", "अंत में अग्रिम")} <b>{money(report.advance)}</b>
        </p>
        <small>
          {t(
            "Naye khaaton ka pehle ka baaki shuruaat mein hai. Advance alag hai.",
            "नए खातों का पहले का बकाया शुरुआत में है। अग्रिम अलग है।",
          )}
        </small>
      </details>
      <Speak
        p={p}
        key={"speech-" + start + end}
        text={[
          "नया उधार " + money(report.credit),
          "पैसे मिले " + money(report.paid),
          "कुल बकाया " + money(report.due),
          "अग्रिम जमा " + money(report.advance),
        ].join("। ")}
      />
      {report.corrections > 0 && (
        <p className="hint">
          {t("Is dauraan sudhaar", "इस दौरान सुधार")} · {report.corrections}.{" "}
          {t("Badli rakam mool tareekh mein hai.", "बदली रकम मूल तारीख़ में है।")}
        </p>
      )}
      <Matching p={p} key={"count-" + start + end} paid={report.paid} />
      <div className="between report-heading">
        <h3>
          {t("Khaate", "खाते")} · {rows.length}
        </h3>
        <button
          aria-pressed={all}
          className="link"
          onClick={() => {
            setAll(!all);
            more(15);
          }}
        >
          {all ? t("Sirf len-den", "सिर्फ़ लेनदेन") : t("Sab dekhein", "सभी देखें")}
        </button>
      </div>
      {!rows.length && <p className="hint">{t("Is dauraan koi entry nahi.", "इस दौरान कोई एंट्री नहीं।")}</p>}
      {rows.slice(0, limit).map(({ r, i }) => {
        const a = book.accounts[i];
        return (
          <button key={r.id} className="report-row" onClick={() => account(a.id)}>
            <span className="ref-num">#{i + 1}</span>
            <div>
              <Person
                a={{
                  ...a,
                  name: t(a.name, sampleHindi(book, a.name)),
                  label: t(a.label, sampleHindi(book, a.label)),
                }}
              />
              <small>
                {t("Diya", "दिया")} {money(r.credit)} · {t("Mile", "मिले")} {money(r.paid)}
              </small>
            </div>
            <span>
              <b>{money(r.end)}</b>
              <small>{due(r.end, t)}</small>
            </span>
            <I name="arrow" n={14} />
          </button>
        );
      })}
      {rows.length > limit && (
        <button className="ghost" onClick={() => more(limit + 20)}>
          {t("Aur dekhein", "और देखें")}
        </button>
      )}
      <button className="ghost" onClick={download}>
        <I name="download" n={17} />
        {t("Sabhi khaate · CSV", "सभी खाते · CSV")}
      </button>
      <p className="hint">
        {t(
          "CSV mein rakam aur isi report ke kramank hain. Naam aur niji note nahi hain. File sambhaal kar rakhein.",
          "CSV में रकम और इसी रिपोर्ट के क्रमांक हैं। नाम और निजी नोट नहीं हैं। फ़ाइल सँभालकर रखें।",
        )}
      </p>
      {error && (
        <p role="alert">{t("File nahi bani. Phir koshish karein.", "फ़ाइल नहीं बनी। फिर कोशिश करें।")}</p>
      )}
    </Sheet>
  );
}
