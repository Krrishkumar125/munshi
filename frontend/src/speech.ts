type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
};

function ctor(): (new () => Rec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechSupported = (): boolean => typeof window !== "undefined" && ctor() !== null;

export function listen(lang: string, onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void): () => void {
  const C = ctor();
  if (!C) {
    onEnd("Voice input needs Chrome or Edge. Typing always works.");
    return () => undefined;
  }
  let rec: Rec;
  let timer: ReturnType<typeof setTimeout>;
  let ended = false;
  let received = false;
  function finish(error?: string) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      try { if (rec.abort) rec.abort(); else rec.stop(); } catch { /* already stopped */ }
    }
    onEnd(error);
  }
  try {
    rec = new C();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = e => {
      if (ended) return;
      const results = Array.from(e.results);
      // A later result list replaces the previous list. A removed or empty
      // segment must not resurrect a once-final amount when recognition ends.
      const parts = results.map(r => r[0]?.transcript.trim() ?? "");
      const text = parts.join(" ").trim();
      const final = !!text && parts.every(Boolean) && results.every(r => r.isFinal);
      received = final;
      onText(text, final);
    };
    rec.onerror = e => finish(e.error === "not-allowed" ? "Microphone permission denied. You can type instead." : "Voice error: " + e.error);
    rec.onend = () => finish(received ? undefined : "No clear speech received. Please try again.");
    timer = setTimeout(() => finish("Voice input timed out. Please try again."), 15000);
    rec.start();
  } catch {
    finish("Voice input unavailable. You can type instead.");
  }
  return () => finish();
}
