import { createRoot } from "react-dom/client";
import { App } from "../../pilot/main";

const root = createRoot(document.getElementById("root")!);
if (window.top !== window) root.render(<p role="alert">Open Munshi in its own tab.</p>);
else {
  root.render(<App practice />);
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => console.warn("Offline copy unavailable"));
}
