import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./assets/type.css";
import "./styles.css";
import { Counter } from "./counter/Counter";

const root = createRoot(document.getElementById("root")!);
export function renderBook(view: "practice" | "classic") {
  root.render(<StrictMode>{view === "practice" ? <Counter /> : <App />}</StrictMode>);
}
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    console.warn("Offline reload is unavailable in this browser.");
  });
}
