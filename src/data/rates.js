/*
 * Exchange rates. The bundled rates in catalog.js are the fallback; when the
 * device is online the latest published rates are fetched in the browser,
 * checked, and cached in localStorage so the next visit (or an offline one)
 * starts from them. Everything here is per 1 GHS, like the catalog.
 *
 * The provider publishes once a day. "Change" compares the current day's rates
 * with the previous day we saw, so it only appears after two different days.
 */
import { CURRENCIES } from './catalog.js';

export const RATES_URL = 'https://open.er-api.com/v6/latest/GHS';
export const RATES_KEY = 'finlo:rates';
/** Ask again after this long. The provider changes daily; an hour keeps it fresh without chatter. */
export const REFRESH_MS = 60 * 60 * 1000;

const CODES = CURRENCIES.map(c => c.code);
const bundled = () => Object.fromEntries(CURRENCIES.map(c => [c.code, c.rate]));

/** { rates, updated (provider time, ms), checked (our time, ms), prev: { rates, updated } | null } */
let snap = { rates: bundled(), updated: null, checked: 0, prev: null };
let storage = null;

function safeLocal() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** Pick out the rates we know, or null if any is missing or not a positive number. */
export function parseRates(body) {
  if (!body || body.result !== 'success' || body.base_code !== 'GHS' || typeof body.rates !== 'object') return null;
  const rates = {};
  for (const code of CODES) {
    const r = code === 'GHS' ? 1 : Number(body.rates[code]);
    if (!Number.isFinite(r) || r <= 0) return null;
    rates[code] = r;
  }
  const updated = Number(body.time_last_update_unix) * 1000;
  return { rates, updated: Number.isFinite(updated) && updated > 0 ? updated : null };
}

function validSnap(s) {
  return s && typeof s === 'object' && s.rates && CODES.every(c => Number.isFinite(s.rates[c]) && s.rates[c] > 0);
}

/** Load the cached rates, if any. Bad or foreign data is ignored. */
export function initRates({ storage: st = safeLocal() } = {}) {
  storage = st;
  snap = { rates: bundled(), updated: null, checked: 0, prev: null };
  try {
    const saved = JSON.parse(storage?.getItem(RATES_KEY) || 'null');
    if (validSnap(saved)) snap = { rates: saved.rates, updated: saved.updated ?? null, checked: saved.checked || 0, prev: validSnap(saved.prev) ? saved.prev : null };
  } catch { /* unreadable cache: keep the bundled rates */ }
  return snap;
}

function save() {
  try { storage?.setItem(RATES_KEY, JSON.stringify(snap)); } catch { /* full or blocked: rates still work this session */ }
}

/** Units of `code` per 1 GHS, or NaN for an unknown code. */
export function rateOf(code) {
  return snap.rates[code] ?? NaN;
}

/**
 * How the price of `code` in cedis moved since the previous published day, as a
 * percentage rounded to 2 places. Positive: it costs more cedis than before.
 * null when there is nothing to compare with.
 */
export function changeOf(code) {
  if (code === 'GHS' || !snap.prev || !snap.prev.rates[code]) return null;
  return Math.round((snap.prev.rates[code] / snap.rates[code] - 1) * 10000) / 100;
}

/** Where the rates came from, for honest copy on screen. */
export function ratesInfo() {
  return { live: snap.updated != null, updated: snap.updated, checked: snap.checked };
}

export function ratesStale(now) {
  return now - snap.checked >= REFRESH_MS;
}

let inflight = null;

/**
 * Fetch the latest rates. Resolves true if what is on screen should change.
 * Never throws: on any failure the current rates stay.
 */
export function refreshRates({ fetchFn = globalThis.fetch, now = Date.now(), force = false } = {}) {
  if (inflight) return inflight;
  if (!force && !ratesStale(now)) return Promise.resolve(false);
  if (typeof fetchFn !== 'function') return Promise.resolve(false);
  inflight = (async () => {
    try {
      const res = await fetchFn(RATES_URL, { cache: 'no-cache' });
      if (!res.ok) return false;
      const next = parseRates(await res.json());
      if (!next) return false;
      const sameDay = next.updated != null && next.updated === snap.updated;
      if (sameDay) {
        snap.checked = now;
        save();
        return false;
      }
      // Keep the previous published day to compare against.
      const prev = snap.updated != null ? { rates: snap.rates, updated: snap.updated } : snap.prev;
      snap = { rates: next.rates, updated: next.updated, checked: now, prev };
      save();
      return true;
    } catch {
      return false;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
