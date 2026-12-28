import { StrictMode, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { Counter } from "./counter/Counter";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

// Keep returning owners on their original ledger, including its recovery UI.
function initialView() {
  if (window.location.hash === "#counter") return true;
  if (window.location.hash === "#classic") return false;
  try { return localStorage.getItem("munshi:v1:ledger") === null; }
  catch { return false; }
}
function Root() {
  const practice = useSyncExternalStore(subscribe, initialView);
  return practice ? <Counter/> : <App/>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><Root /></StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    console.warn("Offline reload is unavailable in this browser.");
  });
}
