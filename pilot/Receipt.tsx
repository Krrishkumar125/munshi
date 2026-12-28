import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { history, opening, slip, type Account } from "../src/pilot/book";
import { I, money, date, direction, type Props } from "./ui";

// Only speak with an explicitly local Hindi voice and on an owner's request.
export function Speak({ p, text }: { p: Props; text: string }) {
  const [voice, set] = useState<SpeechSynthesisVoice>();
  const [playing, play] = useState(false);
  const [failed, fail] = useState(false);
  const ready = useRef(true);
  const active = useRef<SpeechSynthesisUtterance>();
  const { t } = p;
  function stop() {
    if (!active.current) return;
    active.current = undefined;
    speechSynthesis.cancel();
    play(false);
  }
  useEffect(() => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    ready.current = true;
    const update = () =>
      set(speechSynthesis.getVoices().find((v) => v.localService && /^hi(?:-|_|$)/i.test(v.lang)));
    const hide = () => {
      if (document.hidden) stop();
    };
    update();
    speechSynthesis.addEventListener("voiceschanged", update);
    document.addEventListener("visibilitychange", hide);
    return () => {
      ready.current = false;
      speechSynthesis.removeEventListener("voiceschanged", update);
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [text]);
  if (!voice) return null;
  async function read() {
    if (active.current) {
      stop();
      return;
    }
    if (!(await p.verify()) || !ready.current || active.current || document.hidden) return;
    if (!speechSynthesis.getVoices().some((v) => v.localService && v.voiceURI === voice!.voiceURI)) {
      fail(true);
      return;
    }
    const line = new SpeechSynthesisUtterance(
      text.replace(
        /[+−]?₹([\d,]+)(?:\.(\d{2}))?/g,
        (_, value: string, paise?: string) =>
          value.replaceAll(",", "") + " रुपये" + (paise ? " " + Number(paise) + " पैसे" : ""),
      ),
    );
    line.voice = voice!;
    line.lang = voice!.lang;
    line.rate = 0.93;
    const finish = (event: SpeechSynthesisEvent) => {
      if (active.current !== line) return;
      active.current = undefined;
      play(false);
      fail(event.type === "error");
    };
    fail(false);
    line.onend = finish;
    line.onerror = finish;
    active.current = line;
    play(true);
    try {
      speechSynthesis.speak(line);
    } catch {
      stop();
      fail(true);
    }
  }
  return (
    <>
      <button className="speak" aria-pressed={playing} onClick={read}>
        <I name="audio" n={17} />
        {playing ? t("Rokein", "रोकें") : t("Hindi mein sunein", "हिन्दी में सुनें")}
      </button>
      {failed && <small role="alert">{t("Awaaz nahi chali.", "आवाज़ नहीं चली।")}</small>}
    </>
  );
}

export function Receipt({
  p,
  a,
  from,
  to,
  text,
}: {
  p: Props;
  a: Account;
  from: string;
  to: string;
  text: string;
}) {
  const {
    t,
    snap: { book },
  } = p;
  const [printing, setPrinting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [limit, more] = useState(15);
  const mounted = useRef(true);
  const entries = history(book, a.id).filter(
    ({ event: e }) => !opening(e.kind) && e.day >= from && e.day <= to,
  );
  useEffect(() => {
    mounted.current = true;
    const reset = () => setPrinting(false);
    window.addEventListener("afterprint", reset);
    return () => {
      mounted.current = false;
      window.removeEventListener("afterprint", reset);
    };
  }, []);
  async function print() {
    if (!(await p.verify()) || !mounted.current) return;
    setFailed(false);
    flushSync(() => setPrinting(true));
    try {
      window.print();
    } catch {
      setFailed(true);
      setPrinting(false);
    }
  }
  const lines = (all: boolean) => (
    <table className="line-items">
      <thead>
        <tr>
          <th>{t("Tareekh", "तारीख़")}</th>
          <th>{t("Len-den", "लेनदेन")}</th>
          <th>{t("Rakam", "रकम")}</th>
        </tr>
      </thead>
      <tbody>
        {entries.slice(0, all ? undefined : limit).map(({ event: e, delta, earlier }) => (
          <tr key={e.id}>
            <td>{date(e.day, t, from.slice(0, 4) !== to.slice(0, 4))}</td>
            <td>
              {direction(e.kind as "udhaar" | "payment", t)}
              {earlier.length > 0 && <small>{t("Sudhaara", "सुधारा")}</small>}
            </td>
            <td>
              {delta > 0 ? "+" : "−"} {money(delta)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      {entries.length > 0 && (
        <details className="closing receipt-lines">
          <summary>
            {t("Har len-den dekhein", "हर लेनदेन देखें")} · {entries.length}
          </summary>
          {lines(false)}
          {entries.length > limit && (
            <button className="ghost" onClick={() => more(limit + 20)}>
              {t("Aur dekhein", "और देखें")}
            </button>
          )}
        </details>
      )}
      <div className="receipt-actions">
        <button onClick={print}>
          <I name="print" n={17} />
          {t("Print / PDF", "प्रिंट / PDF")}
        </button>
        <Speak
          p={p}
          text={slip(book, a.id, from, to, (_, h) => h)
            .split("\n")
            .map((s, i) =>
              i === 1 ? date(from, (_, h) => h, true) + " से " + date(to, (_, h) => h, true) + " तक" : s,
            )
            .join("। ")}
        />
      </div>
      {failed && (
        <small role="alert">
          {t("Print nahi hua. Parchi copy karein.", "प्रिंट नहीं हुआ। पर्ची कॉपी करें।")}
        </small>
      )}
      {printing &&
        createPortal(
          <article className="print-document">
            <header>
              <b>Munshi</b> · {t("Hisaab ki parchi", "हिसाब की पर्ची")}
            </header>
            <h1>{text.split("\n")[0]}</h1>
            <div className="print-summary">
              {text
                .split("\n")
                .slice(1)
                .map((s, i) => (
                  <p key={i}>{s}</p>
                ))}
            </div>
            {entries.length > 0 && lines(true)}
            <p>
              {t(
                "Koi antar ho to kripya dukaan se hisaab mila lein.",
                "कोई अंतर हो तो कृपया दुकान से हिसाब मिला लें।",
              )}
            </p>
            {book.demo && <small>{t("Demo · Kalpanik hisaab", "डेमो · काल्पनिक हिसाब")}</small>}
          </article>,
          document.body,
        )}
    </>
  );
}
