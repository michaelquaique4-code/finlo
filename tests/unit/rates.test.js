import { describe, it, expect, beforeEach } from 'vitest';
import { initRates, rateOf, changeOf, ratesInfo, refreshRates, parseRates, RATES_KEY, REFRESH_MS } from '../../src/data/rates.js';
import { convert, sourceNote } from '../../src/screens/forex.js';
import { NOW } from './helpers.js';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

const DAY1 = Date.UTC(2026, 11, 5, 0, 2) / 1000;
const DAY2 = Date.UTC(2026, 11, 6, 0, 2) / 1000;
const body = (unix, usd = 0.08, extra = {}) => ({
  result: 'success', base_code: 'GHS', time_last_update_unix: unix,
  rates: { GHS: 1, USD: usd, GBP: 0.063, EUR: 0.074, NGN: 120, CAD: 0.11, ZAR: 1.45, JPY: 12, ...extra }
});
const reply = json => async () => ({ ok: true, json: async () => json });

let st;
beforeEach(() => { st = memStorage(); initRates({ storage: st }); });

describe('rates', () => {
  it('start from the bundled sample rates and say so', () => {
    expect(rateOf('USD')).toBe(0.0835);
    expect(ratesInfo().live).toBe(false);
    expect(changeOf('USD')).toBeNull();
    expect(sourceNote(ratesInfo(), NOW)).toMatch(/^Sample rate/);
  });

  it('take live rates, convert with them and cache them', async () => {
    expect(await refreshRates({ fetchFn: reply(body(DAY2)), now: NOW })).toBe(true);
    expect(rateOf('USD')).toBe(0.08);
    expect(convert(1000, 'GHS', 'USD')).toBeCloseTo(80, 6);
    expect(ratesInfo()).toMatchObject({ live: true, updated: DAY2 * 1000 });
    expect(sourceNote(ratesInfo(), NOW)).toBe('Updated 9h ago');
    initRates({ storage: st });
    expect(rateOf('USD')).toBe(0.08);
  });

  it('do not ask again within the hour', async () => {
    let calls = 0;
    const f = async () => { calls++; return { ok: true, json: async () => body(DAY2) }; };
    await refreshRates({ fetchFn: f, now: NOW });
    await refreshRates({ fetchFn: f, now: NOW + REFRESH_MS - 1 });
    expect(calls).toBe(1);
    await refreshRates({ fetchFn: f, now: NOW + REFRESH_MS });
    expect(calls).toBe(2);
  });

  it('show the change only once there is a previous day', async () => {
    await refreshRates({ fetchFn: reply(body(DAY1, 0.08)), now: NOW });
    expect(changeOf('USD')).toBeNull();
    // Same published day again: nothing to compare yet.
    await refreshRates({ fetchFn: reply(body(DAY1, 0.08)), now: NOW + REFRESH_MS, force: true });
    expect(changeOf('USD')).toBeNull();
    // A cedi buys fewer dollars (0.078, down from 0.08), so a dollar costs 2.56% more cedis.
    await refreshRates({ fetchFn: reply(body(DAY2, 0.078)), now: NOW + 2 * REFRESH_MS, force: true });
    expect(changeOf('USD')).toBeCloseTo(2.56, 2);
    expect(changeOf('GHS')).toBeNull();
  });

  it('keep the current rates on a failed or malformed reply', async () => {
    expect(await refreshRates({ fetchFn: async () => ({ ok: false }), now: NOW })).toBe(false);
    expect(await refreshRates({ fetchFn: async () => { throw new TypeError('offline'); }, now: NOW, force: true })).toBe(false);
    expect(await refreshRates({ fetchFn: reply(body(DAY2, -1)), now: NOW, force: true })).toBe(false);
    expect(await refreshRates({ fetchFn: reply({ ...body(DAY2), base_code: 'USD' }), now: NOW, force: true })).toBe(false);
    expect(rateOf('USD')).toBe(0.0835);
    expect(ratesInfo().live).toBe(false);
  });

  it('refuse a reply missing a currency we show', () => {
    const b = body(DAY2);
    delete b.rates.ZAR;
    expect(parseRates(b)).toBeNull();
  });

  it('ignore an unreadable cache', () => {
    initRates({ storage: memStorage({ [RATES_KEY]: '{not json' }) });
    expect(rateOf('USD')).toBe(0.0835);
    initRates({ storage: memStorage({ [RATES_KEY]: JSON.stringify({ rates: { USD: 'x' } }) }) });
    expect(rateOf('USD')).toBe(0.0835);
  });
});
