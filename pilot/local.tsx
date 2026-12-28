import { createRoot } from "react-dom/client";
import { App } from "./main";
const root = createRoot(document.getElementById("root")!);
if (
  window.top !== window ||
  location.origin !== "http://127.0.0.1:4174" ||
  (location.pathname !== "/" && location.pathname !== "/index.html")
) {
  root.render(<p role="alert">Open the separate Munshi pilot at http://127.0.0.1:4174/</p>);
} else {
  root.render(<App practice={false} />);
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => console.warn("Offline shell unavailable"));
}
