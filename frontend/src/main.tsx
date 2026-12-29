import { homeView } from "./routes";

// Enter the full demo with its own restrictive document policy. replace avoids
// an extra stop in browser history. Only load the legacy UI for its own routes.
function route() {
  const view = homeView(location.hash, (key) => localStorage.getItem(key));
  if (view === "dukaan" || view === "collections") {
    location.replace("./dukaan.html" + (view === "collections" ? "#collections" : ""));
    return;
  }
  void import("./legacy").then(({ renderBook }) => renderBook(view));
}
window.addEventListener("hashchange", route);
route();
