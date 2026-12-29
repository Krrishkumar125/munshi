import { useEffect, useRef, type ReactNode } from "react";
import { Icon as Base, Logo } from "../frontend/src/counter/Art";
import { formatINR } from "../src/core/money";
import { type T, type Kind, type FollowUp, type Account, LedgerError } from "../src/pilot/book";
import type { Change, Snapshot } from "../src/pilot/storage";

export { Logo };
const extra = {
  book: "M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14",
  wave: "M2 11v2m4-6v10m4-14v18m4-14v10m4-8v6m4-4v2",
  print: "M6 9V3h12v6M6 18H3V9h18v9h-3m-12-4h12v7H6zM17 11h.2",
  audio: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14",
  chart: "M3 4v17h18M7 16v-4m5 4V6m5 10V9",
  menu: "M4 6h16M4 12h16M4 18h16",
  message: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Zm2 5h10M7 13h6",
  lock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v3",
  edit: "m15 5 4 4M4 20l4.5-.9L21 6.6 17.4 3 4.9 15.5 4 20Z",
  safe: "M12 3 4 6v6q0 6 8 10 8-4 8-10V6L12 3Zm-4 9 3 3 5-6",
  file: "M5 2h10l4 4v16H5V2Zm10 0v5h4M9 12h6m-6 4h6",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  upload: "M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5",
  copy: "M8 8h12v13H8zM4 16V3h11",
  flag: "M5 22V3c5-4 8 4 15 0v11c-7 4-10-4-15 0",
  calendar: "M3 5h18v16H3V5Zm5-3v6m8-6v6M3 11h18m-14 4h2m3 0h2",
  share: "M8 9H4v12h16V9h-4m-4 5V2M7 7l5-5 5 5",
  cash: "M2 5h20v14H2V5Zm3 7h1m12 0h1m-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  note: "M4 3h16v14l-4 4H4V3Zm4 5h8m-8 4h5m3 9v-5h4",
  database: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0Zm0 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0",
};
type Glyph = keyof typeof extra | Parameters<typeof Base>[0]["name"];
export function I({ name, n = 20 }: { name: Glyph; n?: number }) {
  if (!(name in extra)) return <Base name={name as Parameters<typeof Base>[0]["name"]} size={n} />;
  return (
    <svg
      aria-hidden="true"
      width={n}
      height={n}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={extra[name as keyof typeof extra]} />
    </svg>
  );
}
export const money = (v: number) => formatINR(Math.abs(v));
export const due = (v: number, t: T) =>
  v < 0 ? t("Advance", "अग्रिम जमा") : v ? t("Baaki", "बकाया") : t("Hisaab saaf", "हिसाब साफ़");
export const direction = (kind: Kind, t: T) =>
  kind === "udhaar"
    ? t("Udhaar diya", "उधार दिया")
    : kind === "payment"
      ? t("Paise mile", "पैसे मिले")
      : kind === "openingDue"
        ? t("Pehle ka baaki", "पहले का बकाया")
        : t("Pehle ka advance", "पहले से जमा");
export const stateTitle = (state: FollowUp["state"], t: T) =>
  ({
    promise: t("Vaada", "वादा"),
    dispute: t("Rakam par sawaal", "रकम पर सवाल"),
    paused: t("Rok rakha hai", "रोक रखा है"),
    note: t("Niji note", "निजी नोट"),
  })[state];
export function date(day: string, t: T, year = false) {
  return new Date(day).toLocaleDateString(t("en-IN", "hi-IN"), {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
}
export function errorMessage(e: unknown, t: T) {
  const code = e instanceof LedgerError ? e.message : e instanceof Error ? e.name : "invalid";
  switch (code) {
    case "stale":
    case "duplicate":
      return t(
        "Bahi badal gayi hai. Nayi rakam dekhne ke liye dobara kholen.",
        "बही बदल गई है। नई रकम देखने के लिए दोबारा खोलें।",
      );
    case "QuotaExceededError":
      return t("Jagah kam hai. Koi badlaav save nahi hua.", "जगह कम है। कोई बदलाव सेव नहीं हुआ।");
    case "blocked":
      return t("Doosre tab band karke dobara kholen.", "दूसरे टैब बंद करके दोबारा खोलें।");
    case "SecurityError":
    case "NotAllowedError":
      return t(
        "Browser mein storage ki anumati dein. Koi badlaav nahi hua.",
        "ब्राउज़र में स्टोरेज की अनुमति दें। कोई बदलाव नहीं हुआ।",
      );
    case "AbortError":
    case "aborted":
      return t("Save beech mein ruk gaya. Dobara jaanchein.", "सेव बीच में रुक गया। दोबारा जाँचें।");
    case "name":
      return t("Yeh naam pehle se hai. Alag pehchaan dein.", "यह नाम पहले से है। अलग पहचान दें।");
    case "size":
      return t("Bahi bahut badi hai. Seema 5 MB hai.", "बही बहुत बड़ी है। सीमा 5 MB है।");
    case "unchanged":
      return t(
        "Yahi bahi pehle se khuli hai. Pichhli copy rakhi gayi hai.",
        "यही बही पहले से खुली है। पिछली कॉपी रखी गई है।",
      );
    case "future":
      return t(
        "File mein aaj ke baad ki entry hai. Phone aur file ki tareekh jaanchein.",
        "फ़ाइल में आज के बाद की एंट्री है। फ़ोन और फ़ाइल की तारीख़ जाँचें।",
      );
    case "date":
      return t(
        "Tareekh aur samay jaanchein. Koi badlaav nahi hua.",
        "तारीख़ और समय जाँचें। कोई बदलाव नहीं हुआ।",
      );
    case "unsupported":
      return t(
        "Yeh file nahi khul sakti. Munshi ki v1 ya v2 file chunein.",
        "यह फ़ाइल नहीं खुल सकती। मुंशी की v1 या v2 फ़ाइल चुनें।",
      );
    case "missing":
      return t(
        "Bahi ka record nahi mila. Apni aakhri backup file jaanchein.",
        "बही का रिकॉर्ड नहीं मिला। अपनी आख़िरी बैकअप फ़ाइल जाँचें।",
      );
    case "same":
      return t("Purani aur nayi entry ek jaisi hain.", "पुरानी और नई एंट्री एक जैसी हैं।");
    case "mismatch":
      return t(
        "File aur hisaab ka milaan nahi hua. Purani bahi surakshit hai.",
        "फ़ाइल और हिसाब का मिलान नहीं हुआ। पुरानी बही सुरक्षित है।",
      );
    default:
      return t(
        "Badlaav nahi hua. Bahi, file aur storage jaanchein.",
        "बदलाव नहीं हुआ। बही, फ़ाइल और स्टोरेज जाँचें।",
      );
  }
}
export type Props = {
  snap: Snapshot;
  t: T;
  close: () => void;
  save: (change: Change, intent: string) => Promise<void>;
  verify: () => Promise<boolean>;
  busy: boolean;
  error: string;
  stale: boolean;
};
export function Notice({ error, stale, t }: Pick<Props, "error" | "stale" | "t">) {
  return error ? (
    <div className="warning" role="alert">
      {error}{" "}
      {stale && <button onClick={() => location.reload()}>{t("Dobara kholen", "दोबारा खोलें")}</button>}
    </div>
  ) : null;
}
export function Sheet({ title, children, p }: { title: string; children: ReactNode; p: Props }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const el = ref.current!;
    el.scrollTop = 0;
    el.querySelector("h2")?.focus({ preventScroll: true });
  }, [title, p.error]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!p.busy) p.close();
      }}
      aria-labelledby="sheet-title"
    >
      <header className="between">
        <h2 id="sheet-title" tabIndex={-1}>
          {title}
        </h2>
        <button
          className="icon"
          aria-label={p.t("Band karein", "बंद करें")}
          disabled={p.busy}
          onClick={p.close}
        >
          <I name="x" />
        </button>
      </header>
      <Notice {...p} />
      {children}
    </dialog>
  );
}
export function Person({ a }: { a: Account }) {
  return (
    <div className="who">
      <strong>{a.name}</strong>
      {a.label && (
        <span>
          <I name="lock" n={13} />
          {a.label}
        </span>
      )}
    </div>
  );
}
export function Avatar({ a }: { a: Account }) {
  const initials = a.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden="true" className={"avatar tone" + (a.id.charCodeAt(a.id.length - 1) % 5)}>
      {initials}
    </span>
  );
}
