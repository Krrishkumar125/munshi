export const classicKey = "munshi:v1:ledger";
export const counterKey = "munshi:practice:v1";

// Never interpret a failed read or malformed snapshot as an empty device.
// Both old books have their own recovery UI and must keep control of their data.
export function homeView(hash: string, read: (key: string) => string | null) {
  if (hash === "#counter") return "practice";
  if (hash === "#classic") return "classic";
  if (hash === "#collections" || hash === "#collections/account") return "collections";
  try {
    if (read(classicKey) !== null) return "classic";
    if (read(counterKey) !== null) return "practice";
    return "dukaan";
  } catch {
    return "classic";
  }
}
