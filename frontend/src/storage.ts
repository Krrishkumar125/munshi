import { parseLedger, type Lang, type Ledger } from "../../src/core/index.js";

const LEDGER_KEY = "munshi:v1:ledger";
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

export function loadLedger(): Ledger | null {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    return raw ? parseLedger(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLedger(l: Ledger): void {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(l));
  } catch {
    /* storage full or blocked: the app keeps working in memory */
  }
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

export function forgetEverything(): void {
  localStorage.removeItem(LEDGER_KEY);
  localStorage.removeItem(SETTINGS_KEY);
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
