import { createSeed } from '../../src/state/seed.js';

/** A fixed "now": Sunday 6 December 2026, 09:41 in Accra (UTC+0). */
export const NOW = Date.UTC(2026, 11, 6, 9, 41);

export function seed(now = NOW) {
  return createSeed(now);
}

/** A deterministic mutation context. */
let counter = 0;
export function ctx(now = NOW) {
  return { now, id: p => (p || 'x') + 'test' + ++counter, rand: () => 0.5 };
}

/** Deep copy, for "nothing changed" assertions. */
export const snap = s => JSON.parse(JSON.stringify(s));
