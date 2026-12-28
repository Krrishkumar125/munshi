import { useEffect, useRef, useState } from "react";
import {
  formatINR,
  normalizeDigits,
  parseAmount,
  type Direction,
  type Ledger,
  type Proposal,
} from "../../../src/core/index.js";
import { listen, speechSupported } from "../speech";
import { draft, readNote } from "./model";
import { Breakdown, Sheet, type Translate } from "./Shared";
import { Icon } from "./Art";

type Props = {
  book: Ledger;
  id: string;
  current: string;
  t: Translate;
  save: (p: Proposal, repeatAcknowledged: boolean) => boolean;
  blocked: boolean;
  error: string;
};

function NoteInput({
  book,
  id,
  current,
  t,
  chosen,
  onClose,
  onReview,
}: Pick<Props, "book" | "id" | "current" | "t"> & {
  chosen: Direction | null;
  onClose: () => void;
  onReview: (d: Direction, value: string) => void;
}) {
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const session = useRef(0);
  const cancel = useRef<(() => void) | null>(null);
  const example =
    chosen === "udhaar"
      ? t(current + " ko do sau udhaar", current + " को दो सौ उधार")
      : t(current + " ne do sau jama kiye", current + " ने दो सौ जमा किए");
  useEffect(
    () => () => {
      session.current++;
      cancel.current?.();
    },
    [],
  );
  const start = () => {
    const request = ++session.current;
    setNote("");
    setFeedback("");
    setRecording(true);
    cancel.current = listen(
      "hi-IN",
      (text, final) => {
        if (request === session.current && final) setNote(text);
      },
      (err) => {
        if (request !== session.current) return;
        setRecording(false);
        if (err) {
          setNote("");
          setFeedback(
            t("Awaaz nahi mili. Type karein ya keypad chunein.", "आवाज़ नहीं मिली। लिखें या कीपैड चुनें।"),
          );
        }
      },
    );
  };
  const submit = async () => {
    const request = ++session.current;
    setFeedback("");
    setBusy(true);
    try {
      const result = await readNote(book, id, note, chosen);
      if (request !== session.current) return;
      if (!("error" in result)) {
        onReview(result.direction, result.input);
        return;
      }
      switch (result.error) {
        case "unsupported_date":
          setFeedback(t("Sirf aaj ki entry bana sakte hain.", "सिर्फ़ आज की एंट्री बना सकते हैं।"));
          break;
        case "invalid_amount":
          setFeedback(t("Rakam rupayon mein daalein, jaise 20.50.", "रकम रुपयों में डालें, जैसे 20.50।"));
          break;
        case "unconfirmed_payment":
        case "negation":
          setFeedback(
            t(
              "Paise milne ki pushti nahi hui. Koi entry nahi bani.",
              "पैसे मिलने की पुष्टि नहीं हुई। कोई एंट्री नहीं बनी।",
            ),
          );
          break;
        case "different":
        case "multiple_customers":
          setFeedback(
            t(
              "Naam ya len-den alag hai. Chuna hua khata aur button jaanchein.",
              "नाम या लेनदेन अलग है। चुना हुआ खाता और बटन जाँचें।",
            ),
          );
          break;
        case "prior_balance":
        case "goods_return":
          setFeedback(
            t(
              "Purana hisaab pehle jaanchein. Koi entry nahi bani.",
              "पहले पुराना हिसाब जाँचें। कोई एंट्री नहीं बनी।",
            ),
          );
          break;
        default:
          setFeedback(
            t("Ek naam, ek rakam aur udhaar ya jama batayein.", "एक नाम, एक रकम और उधार या जमा बताएँ।"),
          );
      }
    } catch {
      setFeedback(t("Rakam keypad se daalein.", "रकम कीपैड से डालें।"));
    } finally {
      if (request === session.current) setBusy(false);
    }
  };
  return (
    <Sheet title={t("Bolkar ya likhkar", "बोलकर या लिखकर")} onClose={onClose} t={t}>
      <p className="k-hint">
        {t(
          "Sirf practice. Browser awaaz online bhej sakta hai.",
          "सिर्फ़ अभ्यास करें। ब्राउज़र आवाज़ ऑनलाइन भेज सकता है।",
        )}
      </p>
      {speechSupported() ? (
        <button
          className="k-voice"
          disabled={busy}
          onClick={() => {
            if (!recording) return start();
            ++session.current;
            cancel.current?.();
            setRecording(false);
            setNote("");
          }}
        >
          <Icon name="mic" />
          {recording
            ? t("Sun rahe hain · Rokein", "सुन रहे हैं · रोकें")
            : t("Bolna shuru karein", "बोलना शुरू करें")}
        </button>
      ) : (
        <p>{t("Mic uplabdh nahi hai. Neeche likhein.", "माइक उपलब्ध नहीं है। नीचे लिखें।")}</p>
      )}
      <label>
        {t("Ek len-den", "एक लेनदेन")}
        <textarea
          rows={2}
          placeholder={example}
          value={note}
          disabled={recording || busy}
          onChange={(e) => {
            setNote(e.target.value);
            setFeedback("");
          }}
        />
      </label>
      <small>
        {t("Jaise", "जैसे")} “{example}”
      </small>
      {feedback && <p role="alert">{feedback}</p>}
      <button
        className="k-primary"
        disabled={!note.trim() || recording || busy}
        onClick={() => void submit()}
      >
        {t("Entry jaanchein", "एंट्री जाँचें")}
      </button>
      <button className="k-secondary" onClick={onClose}>
        {t("Keypad par lautein", "कीपैड पर लौटें")}
      </button>
    </Sheet>
  );
}

export function EntryPad({ book, id, current, t, save, blocked, error }: Props) {
  const [value, setValue] = useState("");
  const [direction, setDirection] = useState<Direction | null>(null);
  const [review, setReview] = useState<Proposal | null>(null);
  const [voice, setVoice] = useState(false);
  const [ack, setAck] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const used = useRef<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const editing = useRef(false);
  const amount = parseAmount(value);
  useEffect(() => {
    if (!review && editing.current) {
      field.current?.focus();
      field.current?.select();
      editing.current = false;
    }
  }, [review]);
  const ready = !!amount && !!direction && !blocked && !invalid;
  const change = (input: string) => {
    const normal = normalizeDigits(input);
    if (!/^\d{0,7}(\.\d{0,2})?$/.test(normal)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setValue(normal);
  };
  const key = (v: string) => {
    // Match typing over the highlighted amount after tapping Edit.
    const selected = field.current?.selectionStart === 0 && field.current?.selectionEnd === value.length;
    const old = selected || (value === "0" && v !== ".") ? "" : value;
    change(v === "del" ? old.slice(0, -1) : v === "." && !old ? "0." : old + v);
  };
  const show = (d: Direction, s: string) => {
    setVoice(false);
    setValue(s);
    setDirection(d);
    setInvalid(false);
    setAck(false);
    setReview(draft(book, id, d, s, new Date()));
  };
  const close = () => {
    setReview(null);
    setAck(false);
  };
  const submit = () => {
    if (!review || blocked || used.current === review.id || (review.requiresOverride && !ack)) return;
    used.current = review.id;
    if (!save(review, ack)) {
      used.current = null;
      return;
    }
    close();
    setDirection(null);
    setValue("");
  };
  const credit = t("Udhaar diya", "उधार दिया");
  const paid = t("Paise mile", "पैसे मिले");
  const preview = t("Entry jaanchein", "एंट्री जाँचें");
  return (
    <div className="k-pad">
      <div className="k-line">
        <h3>{t("Nayi entry", "नई एंट्री")}</h3>
        <button className="k-link" disabled={blocked} onClick={() => setVoice(true)}>
          <Icon name="mic" size={17} />
          {t("Bolein ya likhein", "बोलें या लिखें")}
        </button>
      </div>
      <div className="k-types" role="group" aria-label={t("Len-den", "लेनदेन")}>
        <button aria-pressed={direction === "udhaar"} onClick={() => setDirection("udhaar")}>
          <Icon name="credit" />
          {credit}
        </button>
        <button aria-pressed={direction === "payment"} onClick={() => setDirection("payment")}>
          <Icon name="paid" />
          {paid}
        </button>
      </div>
      <div className="k-value">
        <span>₹</span>
        <input
          ref={field}
          inputMode="none"
          autoComplete="off"
          aria-label={t("Rakam", "रकम")}
          aria-invalid={invalid}
          placeholder="0"
          value={value}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && ready) show(direction, value);
          }}
        />
        {value && (
          <button
            className="k-icon"
            aria-label={t("Rakam hataayein", "रकम हटाएँ")}
            onClick={() => change("")}
          >
            <Icon name="x" />
          </button>
        )}
      </div>
      {invalid && (
        <small role="alert">
          {t("7 ank aur 2 decimal tak. Rakam dobara jaanchein.", "७ अंक और २ दशमलव तक। रकम दोबारा जाँचें।")}
        </small>
      )}
      <div className="k-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((v) => (
          <button
            key={v}
            aria-label={v === "del" ? t("Ek ank hataayein", "एक अंक हटाएँ") : undefined}
            onClick={() => key(v)}
          >
            {v === "del" ? <Icon name="erase" size={23} /> : v}
          </button>
        ))}
      </div>
      <button
        className="k-primary"
        disabled={!ready}
        onClick={() => {
          if (ready) show(direction, value);
        }}
      >
        {amount && !direction ? t("Udhaar ya jama chunein", "उधार या जमा चुनें") : preview}{" "}
        <Icon name="arrow" size={18} />
      </button>
      {voice && (
        <NoteInput
          {...{ book, id, current, t }}
          chosen={direction}
          onClose={() => setVoice(false)}
          onReview={show}
        />
      )}
      {review && (
        <Sheet title={t("Ek baar jaanchein", "एक बार जाँचें")} onClose={close} t={t}>
          <div className="k-reviewName">{current}</div>
          <h3>
            {review.direction === "udhaar" ? credit : paid} · {formatINR(review.amountPaise)}
          </h3>
          <Breakdown
            t={t}
            data={{
              opening: review.balanceBeforePaise,
              closing: review.balanceAfterPaise,
              udhaar: review.direction === "udhaar" ? review.amountPaise : 0,
              payment: review.direction === "payment" ? review.amountPaise : 0,
            }}
          />
          {review.warnings.some((w) => w.kind === "advance") && (
            <p className="k-warn">
              {t(
                "Yeh rakam baaki se zyada hai. Bache paise advance honge.",
                "रकम बकाया से ज़्यादा है। बाकी पैसे अग्रिम जमा होंगे।",
              )}
            </p>
          )}
          {review.warnings.some((w) => w.kind === "large") && (
            <p className="k-warn">{t("Badi rakam hai. Ank jaanchein.", "बड़ी रकम है। अंक जाँचें।")}</p>
          )}
          {review.requiresOverride && (
            <label className="k-warn">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              {t(
                "5 minute mein aisi entry hui hai. Yeh alag len-den hai.",
                "५ मिनट में ऐसी एंट्री हुई है। यह अलग लेनदेन है।",
              )}
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            className="k-primary"
            disabled={blocked || (review.requiresOverride && !ack)}
            onClick={submit}
          >
            <Icon name="check" />
            {t("Pakka karein", "पक्का करें")}
          </button>
          <button
            className="k-secondary"
            onClick={() => {
              editing.current = true;
              close();
            }}
          >
            {t("Badlein", "बदलें")}
          </button>
        </Sheet>
      )}
    </div>
  );
}
