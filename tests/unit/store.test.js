import { describe, it, expect, vi } from 'vitest';
import { createStore } from '../../src/state/store.js';
import { load, save, clear, migrate, fromStorageEvent, STORAGE_KEY } from '../../src/state/persist.js';
import { sendMoney } from '../../src/state/mutations.js';
import { NOW, seed } from './helpers.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
}

describe('store', () => {
  it('notifies subscribers after a successful mutation only', () => {
    const store = createStore(seed(), { now: () => NOW });
    const fn = vi.fn();
    store.subscribe(fn);
    const bad = store.run(sendMoney, { contactId: 'c-abena', amount: '' });
    expect(bad.ok).toBe(false);
    expect(fn).not.toHaveBeenCalled();
    const good = store.run(sendMoney, { contactId: 'c-abena', amount: '10' });
    expect(good.ok).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][1]).toMatchObject({ mutation: 'sendMoney' });
  });

  it('passes the injected clock to mutations', () => {
    const store = createStore(seed(), { now: () => NOW + 5 });
    const r = store.run(sendMoney, { contactId: 'c-abena', amount: '10' });
    expect(r.tx.ts).toBe(NOW + 5);
  });

  it('generates unique ids', () => {
    const store = createStore(seed());
    const ids = new Set();
    for (let i = 0; i < 50; i++) ids.add(store.run(sendMoney, { contactId: 'c-abena', amount: '1' }).tx.id);
    expect(ids.size).toBe(50);
  });

  it('unsubscribes', () => {
    const store = createStore(seed());
    const fn = vi.fn();
    const off = store.subscribe(fn);
    off();
    store.run(sendMoney, { contactId: 'c-abena', amount: '1' });
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('persistence', () => {
  it('round-trips state through storage', () => {
    const storage = memoryStorage();
    const s = seed();
    s.main.balance = 1234.56;
    expect(save(storage, s, NOW)).toBe(true);
    const { state, source } = load(storage, seed);
    expect(source).toBe('storage');
    expect(state).toEqual(s);
  });

  it('falls back to a fresh seed when storage is empty, corrupt or from the future', () => {
    const storage = memoryStorage();
    expect(load(storage, seed).source).toBe('seed');
    storage.setItem(STORAGE_KEY, '{not json');
    expect(load(storage, seed).source).toBe('seed');
    storage.setItem(STORAGE_KEY, JSON.stringify({ state: { ...seed(), version: 99 } }));
    expect(load(storage, seed).source).toBe('seed');
    storage.setItem(STORAGE_KEY, JSON.stringify({ state: { version: 1, tx: 'nope' } }));
    expect(load(storage, seed).source).toBe('seed');
  });

  it('survives storage that throws', () => {
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
    expect(load(broken, seed).source).toBe('seed');
    expect(save(broken, seed())).toBe(false);
    expect(clear(broken)).toBe(false);
  });

  it('rejects states without a version', () => {
    expect(migrate({ ...seed(), version: undefined })).toBeNull();
  });

  it('reads state written by another tab', () => {
    const s = seed();
    const e = { key: STORAGE_KEY, newValue: JSON.stringify({ version: 1, state: s }) };
    expect(fromStorageEvent(e)).toEqual(s);
    expect(fromStorageEvent({ key: 'other', newValue: '{}' })).toBeNull();
    expect(fromStorageEvent({ key: STORAGE_KEY, newValue: null })).toBeNull();
  });
});
