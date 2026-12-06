/*
 * Persistence to localStorage, versioned so the shape can change later.
 *
 * Saved form: { version, savedAt, state }. On load the version is checked and
 * migrated; anything unreadable falls back to a fresh seed instead of breaking
 * the app. Storage can be unavailable (private browsing, quota), so every call
 * is guarded and reports failure rather than throwing.
 */
import { SCHEMA_VERSION } from './seed.js';

export const STORAGE_KEY = 'finlo:state';

/** Each entry upgrades state from version n to n + 1. Add one here when the shape changes. */
const MIGRATIONS = {
  // 1: state => { ...state, newField: default, version: 2 }
};

const REQUIRED = ['session', 'user', 'main', 'usd', 'card', 'settings', 'contacts', 'tx', 'goals', 'locks', 'notifications', 'requests'];

export function isValidState(s) {
  return !!s && typeof s === 'object' && REQUIRED.every(k => k in s) &&
    Array.isArray(s.tx) && Array.isArray(s.goals) && typeof s.main?.balance === 'number';
}

export function migrate(state) {
  let s = state;
  if (!s || typeof s.version !== 'number') return null;
  while (s.version < SCHEMA_VERSION) {
    const step = MIGRATIONS[s.version];
    if (!step) return null;
    s = step(s);
  }
  if (s.version > SCHEMA_VERSION) return null; // saved by a newer build; do not guess
  return isValidState(s) ? s : null;
}

/** Returns { state, source } where source is 'storage' or 'seed'. */
export function load(storage, makeSeed) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const state = migrate(parsed?.state);
      if (state) return { state, source: 'storage' };
    }
  } catch {
    /* unreadable: fall through to a fresh seed */
  }
  return { state: makeSeed(), source: 'seed' };
}

export function save(storage, state, now = Date.now()) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ version: state.version, savedAt: now, state }));
    return true;
  } catch {
    return false;
  }
}

export function clear(storage) {
  try {
    storage?.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Parse the payload of a cross-tab 'storage' event. Null if it is not ours or not usable. */
export function fromStorageEvent(e) {
  if (e.key !== STORAGE_KEY || !e.newValue) return null;
  try {
    return migrate(JSON.parse(e.newValue)?.state);
  } catch {
    return null;
  }
}
