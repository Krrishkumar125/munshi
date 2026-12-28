import { useState } from "react";

// Only the display preference follows a user between the two public demos.
// Classic retains its settings and the separate pilot keeps its existing key.
export function useDisplayLanguage(practice: boolean) {
  const key = practice ? "munshi:practice:language" : "language";
  const [hi, set] = useState(() => {
    try {
      return localStorage.getItem(key) === "hi";
    } catch {
      return false;
    }
  });
  function choose(value: boolean) {
    set(value);
    try {
      localStorage.setItem(key, value ? "hi" : "roman");
    } catch {
      // Still allow the language to change in memory.
    }
  }
  return [hi, choose] as const;
}
