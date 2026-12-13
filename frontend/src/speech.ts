type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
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
  const rec = new C();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  let err: string | undefined;
  rec.onresult = (e) => {
    let text = "";
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      final = (e.results[i] as unknown as { isFinal?: boolean }).isFinal === true;
    }
    onText(text, final);
  };
  rec.onerror = (e) => {
    err = e.error === "not-allowed" ? "Microphone permission denied. You can type instead." : "Voice error: " + e.error;
  };
  rec.onend = () => onEnd(err);
  rec.start();
  return () => rec.stop();
}
