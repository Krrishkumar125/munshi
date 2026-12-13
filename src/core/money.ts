export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function formatINR(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const whole = rupees.toLocaleString("en-IN");
  return sign + "\u20B9" + whole + (rem ? "." + String(rem).padStart(2, "0") : "");
}
