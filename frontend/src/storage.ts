import { parseLedger, type Lang, type Ledger } from "../../src/core/index.js";

import { classicKey as LEDGER_KEY } from "./routes";
const SETTINGS_KEY = "munshi:v1:settings";

export interface Settings {
  backendUrl: string;
  simulateOutage: boolean;
  micLang: "hi-IN" | "en-IN";
  reminderLang: Lang;
}

export const defaultSettings = (): Settings => ({
  backendUrl: (import.meta.env?.VITE_MUNSHI_API_URL ?? "").replace(/\/$/, ""),
  simulateOutage: false,
  micLang: "hi-IN",
  reminderLang: "hinglish",
});

export type LedgerSnapshot = { ledger: Ledger | null; raw: string | null; error: string };

export function readSnapshot(key = LEDGER_KEY): LedgerSnapshot {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
    return { raw, ledger: raw === null ? null : parseLedger(JSON.parse(raw)), error: "" };
  } catch {
    return { raw, ledger: null, error: raw === null
      ? "Browser storage unavailable. Enable storage and reload before recording entries."
      : "Saved data could not be read. Download the original before restoring a valid backup." };
  }
}

/** Detect a newer tab or a cleared ledger before writing. Never claim success on a quota error. */
export function writeSnapshot(next: Ledger, previous: LedgerSnapshot, restore = false, key = LEDGER_KEY): LedgerSnapshot {
  if (previous.error && !restore) throw new Error(previous.error);
  const raw = JSON.stringify(next);
  if (localStorage.getItem(key) !== previous.raw) {
    throw new Error("This ledger changed in another tab. Reload before making changes.");
  }
  localStorage.setItem(key, raw);
  return { ledger: next, raw, error: "" };
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      backendUrl: typeof s.backendUrl === "string" ? s.backendUrl : d.backendUrl,
      simulateOutage: s.simulateOutage === true,
      micLang: s.micLang === "en-IN" ? "en-IN" : "hi-IN",
      reminderLang: s.reminderLang === "en" || s.reminderLang === "hi" ? s.reminderLang : "hinglish",
    };
  } catch {
    return d;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
