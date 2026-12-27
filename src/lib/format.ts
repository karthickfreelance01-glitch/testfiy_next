/** Formatting helpers shared by server and client (no secrets, no Node APIs). */

const TZ = "Asia/Kolkata";

export const inr = (n: number | string | null | undefined, decimals = 0) =>
  n === null || n === undefined || n === ""
    ? "—"
    : "₹" +
      Number(n).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });

export const num = (n: number | string | null | undefined) =>
  n === null || n === undefined ? "—" : Number(n).toLocaleString("en-IN");

/** Compact rupees for stat tiles: ₹17.2L, ₹2.1K. */
export function inrCompact(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}

const toDate = (d: Date | string | null | undefined) => (d ? (d instanceof Date ? d : new Date(d)) : null);

/** 08 Dec 2026 */
export function fmtDate(d: Date | string | null | undefined): string {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const x = toDate(d);
  return x ? x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ }) : "—";
}

/** 08 Dec 2026, 10:42 AM */
export function fmtDateTime(d: Date | string | null | undefined): string {
  const x = toDate(d);
  if (!x) return "—";
  return `${fmtDate(x)}, ${fmtTime(x)}`;
}

/** 10:42 AM */
export function fmtTime(d: Date | string | null | undefined): string {
  const x = toDate(d);
  return x
    ? x.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: TZ })
    : "—";
}

/** "14:00" or "14:00:00" -> "2:00 PM" */
export function fmtClock(t: string | null | undefined): string {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** DD/MM/YYYY for scorecards */
export function fmtDob(d: string | null | undefined): string {
  if (!d) return "—";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

export function timeAgo(d: Date | string | null | undefined, now = Date.now()): string {
  const x = toDate(d);
  if (!x) return "—";
  const s = Math.round((now - x.getTime()) / 1000);
  if (s < 45) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} days ago`;
  return fmtDate(x);
}

/** 9843122014 -> +91 98431 22014 */
export const fmtMobile = (m: string | null | undefined) =>
  m && /^\d{10}$/.test(m) ? `+91 ${m.slice(0, 5)} ${m.slice(5)}` : m || "—";

/** seconds -> HH:MM:SS */
export function hms(total: number): string {
  const s = Math.max(0, Math.floor(total));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export const initials = (name: string) =>
  name
    .replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const AVATAR_COLORS = ["#102D52", "#E5A323", "#7c3aed", "#e2445c", "#c98500", "#2A5A9C", "#16a34a", "#071D3B"];
export const avatarColor = (name: string) =>
  AVATAR_COLORS[name.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];

export const pct = (n: number | null | undefined, digits = 1) => (n === null || n === undefined ? "—" : `${Number(n).toFixed(digits)}%`);

/** Indian-system number to words, used on invoices and scorecards. */
export function numberToWords(n: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
  const three = (x: number) =>
    x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? " " + two(x % 100) : ""}` : two(x);
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = n % 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rest) parts.push(three(rest));
  return parts.join(" ");
}

/** 98.3471074 -> "Ninety Eight point Three Four Seven One Zero Seven Four" */
export function decimalToWords(value: number, digits = 7): string {
  const [int, frac] = value.toFixed(digits).split(".");
  const d = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
  return `${numberToWords(Number(int))} point ${frac.split("").map((c) => d[Number(c)]).join(" ")}`;
}

/** Current hour greeting in IST. */
export function greeting(now = new Date()): string {
  const h = Number(now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ }));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
