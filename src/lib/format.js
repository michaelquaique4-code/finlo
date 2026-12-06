/* Formatting and parsing for money, dates and names. Pure functions only. */

export const DAY = 86_400_000;
const LOCALE = 'en-GH';

/** Round to the nearest pesewa. Every stored amount passes through this. */
export function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function money(n, dp = 2) {
  return n.toLocaleString(LOCALE, { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

/** "GHS 1,234.50". Always unsigned: callers decide how to show direction. */
export function ghs(n, dp = 2) {
  return 'GHS ' + money(Math.abs(n), dp);
}

/** Short form for tight spaces: "GHS 950", "GHS 1.2K", "GHS 12K". */
export function compact(n) {
  const a = Math.abs(n);
  if (a >= 1000) return 'GHS ' + (a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return ghs(a, 0);
}

/** "+GHS 200.00" or "-GHS 85.00". */
export function signed(n) {
  return (n > 0 ? '+' : '-') + 'GHS ' + money(Math.abs(n), 2);
}

/**
 * Parse what a person typed into an amount field. Accepts "1,250", "GHS 50",
 * "50.5". Rejects anything with more than two decimals or stray characters.
 * Returns NaN when the input is not a usable amount.
 */
export function parseAmount(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  const s = String(input ?? '').trim().replace(/^GHS\s*/i, '').replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) return NaN;
  return Number(s);
}

export function dayKey(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Whole calendar days between two instants, in local time. */
export function daysBetween(a, b) {
  return Math.round((dayKey(b) - dayKey(a)) / DAY);
}

/** "Today", "Yesterday", or "18 Dec". Used for list group headers. */
export function groupLabel(ts, now) {
  const diff = daysBetween(ts, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "8:12" in 24 hour time, matching the prototype. */
export function timeLabel(ts) {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
}

/** "15 Jan 2027" */
export function dateLabel(ts) {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Relative time for contact lists: "Just now", "2h ago", "Yesterday", "18 Dec". */
export function relTime(ts, now) {
  const mins = Math.floor((now - ts) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return mins + 'm ago';
  if (daysBetween(ts, now) === 0) return Math.floor(mins / 60) + 'h ago';
  return groupLabel(ts, now);
}

export function greeting(now) {
  const h = new Date(now).getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Stable, human-readable reference for a transaction: FNL-20261206-A1B2. */
export function txRef(tx) {
  const d = new Date(tx.ts);
  const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const tail = String(tx.id).replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase().padStart(4, '0');
  return 'FNL-' + ymd + '-' + tail;
}

/* ---------- names ---------- */

export function cleanName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

export function firstName(name) {
  return cleanName(name).split(' ')[0] || '';
}

export function initials(name) {
  const parts = cleanName(name).split(' ').filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** "Kwame Asante" becomes "Kwame A." for tight headers. */
export function shortName(name) {
  const parts = cleanName(name).split(' ').filter(Boolean);
  if (parts.length < 2) return parts[0] || '';
  return parts[0] + ' ' + parts[parts.length - 1][0].toUpperCase() + '.';
}

/** "@kwame.a" from "Kwame Asante". Letters only, so it is safe in a URL. */
export function handleFrom(name) {
  const parts = cleanName(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').split(' ').filter(Boolean);
  if (!parts.length) return '@finlo.user';
  return '@' + parts[0] + (parts.length > 1 ? '.' + parts[parts.length - 1][0] : '');
}

/* ---------- phone numbers (Ghana) ---------- */

/**
 * Normalise a Ghanaian mobile number to "+233 24 000 0000".
 * Accepts "024 000 0000", "0240000000", "+233240000000" and "233 24 000 0000".
 * Returns null when it is not a valid Ghana mobile number.
 */
export function normalizeGhPhone(input) {
  const digits = String(input ?? '').replace(/[\s\-().]/g, '');
  let local;
  if (/^0\d{9}$/.test(digits)) local = digits.slice(1);
  else if (/^\+?233\d{9}$/.test(digits)) local = digits.replace(/^\+?233/, '');
  else return null;
  if (!/^[235]/.test(local)) return null; // Ghana mobile ranges start 2x, 5x (and 3x for some fixed lines)
  return '+233 ' + local.slice(0, 2) + ' ' + local.slice(2, 5) + ' ' + local.slice(5);
}

export function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s ?? '').trim());
}
