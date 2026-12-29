import { useEffect, useRef, useState } from "react";
import { listen, speechSupported } from "../frontend/src/speech";
import { capture, type Capture, type ShopMetric } from "../src/pilot/capture";
import { audit, sampleHindi, type T } from "../src/pilot/book";
import { I, Sheet, Person, direction, money, due, type Props } from "./ui";
import { daybook } from "../src/pilot/report";
import { Speak } from "./Receipt";
type Draft = Exclude<Capture, { error: unknown } | { kind: "summary" }>;

function ShopAnswer({ p, metric, today }: { p: Props; metric: ShopMetric; today: string }) {
  const {
    t,
    snap: { book },
  } = p;
  const title = {
    due: ["Kul baaki", "कुल बकाया"],
    advance: ["Kul advance", "कुल अग्रिम जमा"],
    paid: ["Aaj paise mile", "आज पैसे मिले"],
    credit: ["Aaj udhaar diya", "आज उधार दिया"],
  } as const;
  const value =
    metric === "due" || metric === "advance" ? audit(book)[metric] : daybook(book, today, today)[metric];
  const [roman, hindi] = title[metric];
  return (
    <section className="answer-card" aria-live="polite">
      <span>{t(roman, hindi)}</span>
      <strong>{money(value)}</strong>
      <small>{t("Poori dukaan ka hisaab", "पूरी दुकान का हिसाब")}</small>
      <Speak p={p} text={hindi + "। " + money(value)} />
    </section>
  );
}

function guidance(error: Extract<Capture, { error: unknown }>["error"], t: T) {
  switch (error) {
    case "unconfirmed_payment":
    case "negation":
      return t(
        "Paise milne ki pushti nahi hui. Cash ya bank mein jaanchein. Abhi kuch nahi likha.",
        "पैसे मिलने की पुष्टि नहीं हुई। नकद या बैंक में जाँचें। अभी कुछ नहीं लिखा।",
      );
    case "prior_balance":
      return t(
        "Yeh baaki rakam ho sakti hai. Sirf aaj diye ya mile paise bataayein.",
        "यह बकाया रकम हो सकती है। सिर्फ़ आज दिए या मिले पैसे बताएँ।",
      );
    case "question":
      return t(
        "Puraana baaki khaate mein dekhein. Sirf naya len-den likhein.",
        "पुराना बकाया खाते में देखें। सिर्फ़ नया लेनदेन लिखें।",
      );
    case "self_correction":
    case "ambiguous_amount":
    case "invalid_amount":
    case "missing_amount":
      return t(
        "Ek hi saaf rakam bataayein, ya khaate mein ank chunein.",
        "एक ही साफ़ रकम बताएँ या खाते में अंक चुनें।",
      );
    case "unknown_customer":
      return t(
        "Naam nahi mila. Pehle graahak chunein ya naya khata kholen.",
        "नाम नहीं मिला। पहले ग्राहक चुनें या नया खाता खोलें।",
      );
    case "ambiguous_direction":
      return t(
        "Udhaar diya ya paise mile? Naam aur rakam ke saath bataayein.",
        "उधार दिया या पैसे मिले? नाम और रकम के साथ बताएँ।",
      );
    case "unsupported_date":
      return t("Yahaan sirf aaj ke len-den likhein.", "यहाँ सिर्फ़ आज के लेनदेन लिखें।");
    default:
      return t(
        "Ek baar mein ek graahak aur ek len-den bataayein.",
        "एक बार में एक ग्राहक और एक लेनदेन बताएँ।",
      );
  }
}

export function QuickEntry({
  p,
  voice,
  today,
  review,
  show,
}: {
  p: Props;
  voice: boolean;
  today: string;
  review: (id: string, kind: Exclude<Draft["kind"], "balance">, value: string) => void;
  show: (id: string) => void;
}) {
  const {
    snap: { book },
    t,
  } = p;
  const [text, setText] = useState("");
  const [interim, hear] = useState("");
  const [error, warn] = useState("");
  const [choices, choose] = useState<Draft>();
  const [metric, showMetric] = useState<ShopMetric>();
  const [recording, record] = useState(false);
  const [waiting, wait] = useState(false);
  const request = useRef(0);
  const abort = useRef<() => void>();
  const example = t("Sunita ne do sau rupaye diye", "सुनीता ने दो सौ रुपये दिए");
  useEffect(() => {
    const stop = () => {
      request.current++;
      abort.current?.();
      abort.current = undefined;
    };
    const hide = () => {
      if (document.hidden) {
        stop();
        record(false);
        wait(false);
        hear("");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function change(value: string) {
    request.current++;
    setText(value);
    warn("");
    choose(undefined);
    showMetric(undefined);
  }
  function mic() {
    const key = ++request.current;
    if (recording) {
      abort.current?.();
      record(false);
      hear("");
      return;
    }
    record(true);
    setText("");
    hear("");
    warn("");
    choose(undefined);
    showMetric(undefined);
    let final = "";
    abort.current = listen(
      "hi-IN",
      (line, complete) => {
        if (key !== request.current) return;
        final = complete ? line : "";
        hear(line);
      },
      (failure) => {
        if (key !== request.current) return;
        record(false);
        hear("");
        if (!failure && final && final.length <= 240) setText(final);
        else
          warn(
            failure?.includes("denied")
              ? t(
                  "Mic ki anumati nahi mili. Neeche likh sakte hain.",
                  "माइक की अनुमति नहीं मिली। नीचे लिख सकते हैं।",
                )
              : t("Saaf nahi suna. Dobara bolein ya likhein.", "साफ़ नहीं सुना। दोबारा बोलें या लिखें।"),
          );
      },
    );
  }
  async function parse() {
    const key = ++request.current;
    wait(true);
    warn("");
    try {
      const answer = await capture(book, text);
      if (key !== request.current) return;
      if ("error" in answer) {
        warn(guidance(answer.error, t));
        return;
      }
      if (!(await p.verify()) || key !== request.current) return;
      if (answer.kind === "summary") showMetric(answer.metric);
      else if (answer.kind === "balance" || answer.ids.length > 1) choose(answer);
      else review(answer.ids[0], answer.kind, answer.value);
    } catch {
      if (key === request.current) warn(t("Khaata khol kar rakam daalein.", "खाता खोलकर रकम डालें।"));
    } finally {
      if (key === request.current) wait(false);
    }
  }
  const totals = choices && audit(book);
  const single = choices?.kind === "balance" && choices.ids.length === 1;
  const result = single ? totals?.accounts.find((a) => a.id === choices.ids[0]) : undefined;
  return (
    <Sheet
      p={p}
      title={
        voice ? t("Bolein ya likhein", "बोलें या लिखें") : t("Ek line mein likhein", "एक पंक्ति में लिखें")
      }
    >
      {voice &&
        (speechSupported() ? (
          <div className="recorder">
            <button disabled={waiting} onClick={mic} aria-pressed={recording}>
              <I name={recording ? "x" : "mic"} n={23} />
              {recording ? t("Radd karein", "रद्द करें") : t("Bolna shuru karein", "बोलना शुरू करें")}
            </button>
            <p aria-live="polite">
              {recording
                ? interim || t("Sun raha hoon…", "सुन रहा हूँ…")
                : t(
                    "Browser awaaz ko online bhej sakta hai. Sirf demo naam bolein.",
                    "ब्राउज़र आवाज़ ऑनलाइन भेज सकता है। सिर्फ़ डेमो नाम बोलें।",
                  )}
            </p>
          </div>
        ) : (
          <p className="hint">
            {t(
              "Is browser mein mic nahi chalta. Neeche likhein.",
              "इस ब्राउज़र में माइक नहीं चलता। नीचे लिखें।",
            )}
          </p>
        ))}
      <label>
        {t("Naam, rakam aur len-den", "नाम, रकम और लेनदेन")}
        <textarea
          className="spoken"
          rows={2}
          autoComplete="off"
          spellCheck={false}
          disabled={recording || waiting}
          placeholder={example}
          value={text}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {!recording && !text && (
        <div className="try-lines">
          <small>{t("Misaal chunein", "उदाहरण चुनें")}</small>
          {[
            ...(book.demo
              ? [
                  example,
                  t("Ramesh ko 340 udhaar", "रमेश को ३४० उधार"),
                  t("Priya ka kitna baaki hai?", "प्रिया का कितना बाकी है?"),
                ]
              : []),
            t("Aaj kitne paise mile?", "आज कितने पैसे मिले?"),
          ].map((s) => (
            <button key={s} onClick={() => change(s)}>
              {s}
              <I name="arrow" n={15} />
            </button>
          ))}
        </div>
      )}
      {text.length > 240 && (
        <p role="alert" className="warning">
          {t("240 akshar tak ek chhoti entry likhein.", "२४० अक्षर तक एक छोटी एंट्री लिखें।")}
        </p>
      )}
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {metric ? (
        <ShopAnswer p={p} metric={metric} today={today} />
      ) : choices && totals ? (
        <div className="matches" aria-live="polite">
          <h3>{single ? t("Abhi ka hisaab", "अभी का हिसाब") : t("Kaun sa khaata?", "कौन सा खाता?")}</h3>
          {choices.kind !== "balance" && (
            <p>
              {direction(choices.kind, t)} · ₹{choices.value}
            </p>
          )}
          {book.accounts.map(
            (a, i) =>
              choices.ids.includes(a.id) && (
                <button
                  className="between"
                  key={a.id}
                  onClick={() =>
                    choices.kind === "balance" ? show(a.id) : review(a.id, choices.kind, choices.value)
                  }
                >
                  <Person
                    a={{
                      ...a,
                      name: t(a.name, sampleHindi(book, a.name)),
                      label: t(a.label, sampleHindi(book, a.label)),
                    }}
                  />
                  <span>
                    <b>{money(totals.accounts[i].balance)}</b>
                    <small>{due(totals.accounts[i].balance, t)}</small>
                  </span>
                  <I name="arrow" />
                </button>
              ),
          )}
          {result && <Speak p={p} text={due(result.balance, (_, h) => h) + "। " + money(result.balance)} />}
        </div>
      ) : (
        <button
          className="primary"
          disabled={!text.trim() || text.length > 240 || recording || waiting}
          onClick={parse}
        >
          {t("Entry jaanchein", "एंट्री जाँचें")}
          <I name="arrow" n={16} />
        </button>
      )}
      <p className="hint">
        {metric || choices?.kind === "balance"
          ? t("Sirf hisaab dekha hai. Koi entry nahi bani.", "सिर्फ़ हिसाब देखा है। कोई एंट्री नहीं बनी।")
          : t("Pakka karne se pehle kuch save nahi hoga.", "पक्का करने से पहले कुछ सेव नहीं होगा।")}
      </p>
    </Sheet>
  );
}
