import { useRef, useState } from "react";
import { Speak } from "./Receipt";
import { makeId } from "../src/core/ledger";
import { parseAmount } from "../src/core/accounts";
import { normalizeDigits } from "../src/core/numbers";
import {
  conflictingAccount,
  dayValid,
  keyName,
  opening,
  repeated,
  sampleHindi,
  signed,
  shopDay,
  type Kind,
  type Account,
  type Movement,
  type FollowUp,
  type T,
} from "../src/pilot/book";
import { I, Sheet, Person, date, due, money, direction, stateTitle, type Props } from "./ui";

function Amount({
  value,
  change,
  t,
  outstanding = 0,
}: {
  value: string;
  change: (n: string) => void;
  t: T;
  outstanding?: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const replacing = useRef(!!value);
  function key(k: string) {
    const all = ref.current?.selectionStart === 0 && ref.current?.selectionEnd === value.length;
    const old = all || (replacing.current && k !== "del") ? "" : value;
    replacing.current = false;
    if (k === "del") change(old.slice(0, -1));
    else if (!old && k === ".") change("0.");
    else if (old.length < 14) change((old === "0" && k !== "." ? "" : old) + k);
  }
  const full = (outstanding / 100).toFixed(2).replace(/\.00$/, "");
  return (
    <>
      <div className="digits">
        <span>₹</span>
        <input
          ref={ref}
          aria-label={t("Rakam", "रकम")}
          inputMode="none"
          autoComplete="off"
          placeholder="0"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            replacing.current = false;
            change(normalizeDigits(e.target.value));
          }}
        />
        {!value && outstanding > 0 && parseAmount(full) === outstanding && (
          <button
            className="settle"
            onClick={() => {
              replacing.current = true;
              change(full);
            }}
          >
            {t("Poora baaki", "पूरा बकाया")} {money(outstanding)}
          </button>
        )}
        {value && (
          <button
            className="icon"
            aria-label={t("Saaf karein", "साफ़ करें")}
            onClick={() => {
              replacing.current = false;
              change("");
            }}
          >
            <I name="x" />
          </button>
        )}
      </div>
      {value && !parseAmount(value) && !/^\d{1,7}\.$/.test(value) && (
        <small className="bad">
          {t("Sahi rakam daalein, jaise 340 ya 20.50", "सही रकम डालें, जैसे 340 या 20.50")}
        </small>
      )}
      <div className="pad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => (
          <button
            key={k}
            onClick={() => key(k)}
            aria-label={k === "del" ? t("Ek ank hataayein", "एक अंक हटाएँ") : undefined}
          >
            {k === "del" ? <I name="erase" n={23} /> : k}
          </button>
        ))}
      </div>
    </>
  );
}
function Modes({ kind, set, t }: { kind: Kind; set: (s: Kind) => void; t: T }) {
  const kinds: Kind[] = opening(kind) ? ["openingDue", "openingAdvance"] : ["udhaar", "payment"];
  return (
    <div className="toggle alternatives">
      {kinds.map((k) => (
        <button key={k} onClick={() => set(k)} aria-pressed={kind === k}>
          {direction(k, t)}
        </button>
      ))}
    </div>
  );
}
export function Entry({
  p,
  a,
  balance,
  initial,
  draft,
  old,
}: {
  p: Props;
  a: Account;
  balance: number;
  initial: Kind;
  draft?: string;
  old?: Movement;
}) {
  const { t, save, busy, stale } = p;
  const [kind, setKind] = useState(initial);
  const [value, setValue] = useState(old ? String(old.amount / 100) : (draft ?? ""));
  const [review, setReview] = useState(() => (draft ? makeId("save") : ""));
  const [received, setReceived] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const amount = parseAmount(value) ?? 0;
  const oldDelta = old ? signed(initial, old.amount) : 0;
  const delta = signed(kind, amount);
  const after = balance + delta - oldDelta;
  const dup = !old && repeated(p.snap.book, a.id, kind, amount, new Date());
  const unchanged = !!old && delta === oldDelta;
  const submit = () =>
    save(
      old
        ? { type: "correct", id: a.id, target: old.id, kind, amount, received }
        : { type: "post", id: a.id, kind: kind as "udhaar" | "payment", amount, received, repeat },
      review,
    );
  return (
    <Sheet
      p={p}
      title={
        review
          ? t("Ek baar jaanchein", "एक बार जाँचें")
          : old
            ? t("Entry sudhaarein", "एंट्री सुधारें")
            : t("Nayi entry", "नई एंट्री")
      }
    >
      <div className="between identity">
        <Person a={a} />
        <span>
          {due(balance, t)} <b>{money(balance)}</b>
        </span>
      </div>
      {old && (
        <p className="hint">
          {date(old.day, t, true)} · {direction(initial, t)} · {money(old.amount)}
          <br />
          {t(
            "Sudhaar isi din ki parchi aur aage ka hisaab badlega.",
            "सुधार इसी दिन की पर्ची और आगे का हिसाब बदलेगा।",
          )}
        </p>
      )}
      {!review ? (
        <>
          <Modes kind={kind} set={setKind} t={t} />
          <Amount
            value={value}
            change={setValue}
            t={t}
            outstanding={kind === "payment" && !old ? balance : 0}
          />
          {amount > 0 && (
            <div className="live-balance" role="status">
              <span>{t("Iske baad", "इसके बाद")}</span>
              <b>
                {due(after, t)} · {money(after)}
              </b>
            </div>
          )}
          <button
            className="primary"
            disabled={!amount || unchanged || stale}
            onClick={() => {
              setReceived(false);
              setRepeat(false);
              setReview(makeId("save"));
            }}
          >
            {t("Entry jaanchein", "एंट्री जाँचें")}
            <I name="arrow" n={16} />
          </button>
        </>
      ) : (
        <>
          <div className="ticket">
            <div>
              <span>
                {t("Abhi", "अभी")} · {due(balance, t)}
              </span>
              <b>{money(balance)}</b>
            </div>
            {old && (
              <div>
                <span>{t("Purani entry hataayein", "पुरानी एंट्री हटाएँ")}</span>
                <b>
                  {oldDelta > 0 ? "−" : "+"}
                  {money(oldDelta)}
                </b>
              </div>
            )}
            <div>
              <span>{direction(kind, t)}</span>
              <b>
                {delta > 0 ? "+" : "−"}
                {money(delta)}
              </b>
            </div>
            <div>
              <strong>
                {t("Naya hisaab", "नया हिसाब")} · {due(after, t)}
              </strong>
              <strong>{money(after)}</strong>
            </div>
          </div>
          <Speak
            p={p}
            text={[
              /\p{N}/u.test(a.name) ? "ग्राहक" : sampleHindi(p.snap.book, a.name),
              direction(kind, (_, h) => h),
              money(amount),
              "नया हिसाब",
              due(after, (_, h) => h),
              money(after),
            ].join("। ")}
          />
          {after < 0 && (
            <p className="hint">
              {t("Graahak ke paise advance mein hain.", "ग्राहक के पैसे अग्रिम जमा हैं।")}
            </p>
          )}
          {amount > 2500000 && (
            <p className="warning">
              {t("Badi rakam hai. Ank dobara jaanchein.", "बड़ी रकम है। अंक दोबारा जाँचें।")}
            </p>
          )}
          {kind === "payment" && (
            <label className="ack">
              <input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} />
              {t(
                "Cash mila ya bank mein paise aa gaye. Sirf screenshot kaafi nahi hai.",
                "नकद मिला या बैंक में पैसे आ गए। सिर्फ़ स्क्रीनशॉट काफ़ी नहीं है।",
              )}
            </label>
          )}
          {dup && (
            <label className="ack">
              <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
              {t(
                "5 minute mein aisi entry hai. Yeh alag len-den hai.",
                "५ मिनट में ऐसी एंट्री है। यह अलग लेनदेन है।",
              )}
            </label>
          )}
          <button
            className="primary"
            disabled={busy || stale || (dup && !repeat) || (kind === "payment" && !received)}
            onClick={submit}
          >
            <I name="check" />
            {old ? t("Sudhaar pakka karein", "सुधार पक्का करें") : t("Pakka karein", "पक्का करें")}
          </button>
          <button className="ghost" disabled={busy} onClick={() => setReview("")}>
            {t("Badlein", "बदलें")}
          </button>
        </>
      )}
    </Sheet>
  );
}

export function Add({ p, initial, existing }: { p: Props; initial: string; existing?: Account }) {
  const { t } = p;
  const [name, setName] = useState(initial);
  const [label, setLabel] = useState(existing?.label ?? "");
  const [kind, setKind] = useState<Kind>("openingDue");
  const [value, setValue] = useState("");
  const [review, setReview] = useState("");
  const [id] = useState(() => existing?.id ?? makeId("person"));
  const amount = !value.trim() || /^0{1,7}(?:\.0{1,2})?$/.test(value.trim()) ? 0 : parseAmount(value);
  const balance = signed(kind, amount ?? 0);
  const conflict = conflictingAccount(p.snap.book, id, name, label);
  const ready =
    keyName(name) &&
    (!label.trim() || keyName(label)) &&
    !conflict &&
    amount !== null &&
    (!existing || existing.name !== name.trim() || existing.label !== label.trim());
  return (
    <Sheet
      p={p}
      title={
        review
          ? t("Khata jaanchein", "खाता जाँचें")
          : existing
            ? t("Naam aur pehchaan", "नाम और पहचान")
            : t("Naya khata", "नया खाता")
      }
    >
      {!review ? (
        <>
          <label>
            {t("Naam · parchi par dikhega", "नाम · पर्ची पर दिखेगा")}
            <input
              autoComplete="off"
              placeholder={t("Jaise Ramesh", "जैसे रमेश")}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            {t("Niji pehchaan · zaroori nahi", "निजी पहचान · ज़रूरी नहीं")}
            <input
              autoComplete="off"
              placeholder={t("Jaise Station ya Market", "जैसे स्टेशन या मार्केट")}
              maxLength={60}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          {conflict && (
            <p className="warning" role="alert">
              {!conflict.label
                ? t(
                    "Pehle is naam ke purane khaate mein niji pehchaan jodein. Phir naya khata kholen.",
                    "पहले इस नाम के पुराने खाते में निजी पहचान जोड़ें। फिर नया खाता खोलें।",
                  )
                : t(
                    "Is naam ka khata pehle se hai. Alag niji pehchaan likhein.",
                    "इस नाम का खाता पहले से है। अलग निजी पहचान लिखें।",
                  )}
            </p>
          )}
          {/\p{N}/u.test(name) && (
            <p className="hint">
              {t(
                "Ank waale naam ki jagah parchi par “Graahak” dikhega.",
                "अंक वाले नाम की जगह पर्ची पर “ग्राहक” दिखेगा।",
              )}
            </p>
          )}
          {!existing && (
            <>
              <label>
                {t("Shuruaati rakam · ₹", "शुरुआती रकम · ₹")}
                <input
                  aria-label={t("Shuruaati rakam", "शुरुआती रकम")}
                  inputMode="decimal"
                  placeholder="0"
                  value={value}
                  onChange={(e) => setValue(normalizeDigits(e.target.value))}
                />
              </label>
              {amount === null && <small className="bad">{t("Rakam jaanchein", "रकम जाँचें")}</small>}
              {!!amount && <Modes kind={kind} set={setKind} t={t} />}
              <p className="hint">
                {t(
                  "Pehle ka hisaab aaj ki bikri mein nahi judega.",
                  "पहले का हिसाब आज की बिक्री में नहीं जुड़ेगा।",
                )}
              </p>
            </>
          )}
          <button className="primary" disabled={!ready || p.stale} onClick={() => setReview(makeId("new"))}>
            {t("Khata jaanchein", "खाता जाँचें")}
          </button>
        </>
      ) : (
        <>
          <div className="ticket">
            <div>
              <strong>{name}</strong>
              <span>{label}</span>
            </div>
            {existing ? (
              <div>
                {t(
                  "Sirf naam aur pehchaan badlenge. Hisaab wahi rahega.",
                  "सिर्फ़ नाम और पहचान बदलेंगे। हिसाब वही रहेगा।",
                )}
              </div>
            ) : (
              <div>
                <span>{due(balance, t)}</span>
                <strong>{money(balance)}</strong>
              </div>
            )}
          </div>
          <button
            className="primary"
            disabled={p.stale || p.busy}
            onClick={() =>
              p.save(
                existing
                  ? { type: "profile", id, name, label }
                  : { type: "create", id, name, label, opening: balance },
                review,
              )
            }
          >
            {existing ? t("Badlaav pakka karein", "बदलाव पक्का करें") : t("Khata kholen", "खाता खोलें")}
          </button>
          <button disabled={p.busy} className="ghost" onClick={() => setReview("")}>
            {t("Badlein", "बदलें")}
          </button>
        </>
      )}
    </Sheet>
  );
}

export function Follow({ p, a, schedule }: { p: Props; a: Account; schedule: boolean }) {
  const { t } = p;
  const [token] = useState(() => makeId("note"));
  const [state, setState] = useState<FollowUp["state"]>(
    schedule ? "promise" : (a.follow?.state ?? "promise"),
  );
  const [day, setDay] = useState(a.follow?.date ?? "");
  const [invalidInput, setInvalidInput] = useState(false);
  const today = shopDay();
  const invalidDay =
    state === "promise" &&
    (invalidInput || (day !== "" && (!dayValid(day) || (day < today && day !== a.follow?.date))));
  const [note, setNote] = useState(a.follow?.note ?? "");
  const opt: FollowUp["state"][] = ["promise", "dispute", "paused", "note"];
  return (
    <Sheet p={p} title={t("Niji note", "निजी नोट")}>
      <Person a={a} />
      <div className="choices">
        {opt.map((v) => (
          <button aria-pressed={state === v} key={v} onClick={() => setState(v)}>
            {stateTitle(v, t)}
          </button>
        ))}
      </div>
      {state === "promise" && (
        <label>
          {t("Vaade ki tareekh · zaroori nahi", "वादे की तारीख़ · ज़रूरी नहीं")}
          <input
            type="date"
            value={day}
            min={a.follow?.date && a.follow.date < today ? a.follow.date : today}
            onChange={(e) => {
              setInvalidInput(e.target.validity.badInput);
              setDay(e.target.value);
            }}
            aria-invalid={invalidDay}
          />
          {invalidDay && (
            <small className="bad" role="alert">
              {t("Aaj ya aage ki tareekh chunein.", "आज या आगे की तारीख़ चुनें।")}
            </small>
          )}
        </label>
      )}
      <label>
        {t("Apne liye likhein", "अपने लिए लिखें")}
        <input autoComplete="off" maxLength={240} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="hint">
        {t(
          "Sirf aapki bahi aur backup mein rahega. Na parchi mein dikhega, na baaki badlega.",
          "सिर्फ़ आपकी बही और बैकअप में रहेगा। न पर्ची में दिखेगा, न बकाया बदलेगा।",
        )}
      </p>
      <button
        disabled={p.busy || p.stale || invalidDay || (state === "note" && !keyName(note))}
        className="primary"
        onClick={() =>
          p.save(
            {
              type: "follow",
              id: a.id,
              value: { state, note: note.trim(), ...(state === "promise" && day ? { date: day } : {}) },
            },
            token,
          )
        }
      >
        {t("Note rakhein", "नोट रखें")}
      </button>
      {a.follow && (
        <button
          disabled={p.busy || p.stale}
          className="ghost"
          onClick={() => p.save({ type: "follow", id: a.id }, token)}
        >
          {t("Note hataayein", "नोट हटाएँ")}
        </button>
      )}
    </Sheet>
  );
}
