/*
 * The app: one store, its persistence, transient view state, and the render loop.
 *
 * Data flow, the same contract the prototype had but enforced:
 *
 *   action -> run(mutation, input) -> store emits -> save + render()
 *
 * Store state is what would live on a server (money, goals, history). `ui` is
 * view state that only matters while the page is open (which step of the send
 * flow you are on, the selected insights period). Both feed the renderers, and
 * every renderer is a function of (state, now) that reads `ui` as needed.
 */
import { createStore } from './state/store.js';
import { load, save, clear, fromStorageEvent } from './state/persist.js';
import { createSeed } from './state/seed.js';
import { matureLocks } from './state/mutations.js';

export const ui = {
  ob: 0,
  authTab: 'cr',
  pin: { mode: 'create', phase: 'enter', value: '', first: '' },
  send: { step: 1, to: null, amt: '', query: '', result: null },
  saveTab: 'goals',
  period: 'month',
  filter: 'all',
  pendingFilter: null,
  historyLimit: 30,
  fx: { from: 'GHS', to: 'USD', amount: '1000', picking: 'to' },
  lockDays: 30,
  goalId: null,
  newGoal: { ico: '📱', freq: 'weekly' },
  billId: null,
  txId: null,
  cat: null,
  reqContactId: null,
  budgetDraft: null,
  limitDraft: null
};

let store = null;
let storage = null;
const renderers = [];
let rendering = false;

export function addRenderer(fn) {
  renderers.push(fn);
}

/** Re-derive every screen from state. Cheap: renderers only touch the DOM when output changes. */
export function render() {
  if (!store || rendering) return;
  rendering = true;
  try {
    const s = store.getState(), now = store.now();
    for (const fn of renderers) fn(s, now);
  } finally {
    rendering = false;
  }
}

export const getState = () => store.getState();
export const now = () => store.now();

/** Run a mutation for real. Subscribers save and re-render on success. */
export function run(mutation, input) {
  return store.run(mutation, input);
}

/**
 * Ask a mutation whether it would succeed, without changing anything. Used to
 * validate a step (like the send amount) before the person commits to it.
 */
export function preflight(mutation, input) {
  const copy = structuredClone(store.getState());
  return mutation(copy, input, { now: store.now(), id: p => (p || 'x') + 'preflight', rand: () => 0 });
}

export function initApp({ storage: st = safeStorage(), clock = () => Date.now() } = {}) {
  storage = st;
  const { state, source } = load(storage, () => createSeed(clock()));
  store = createStore(state, { now: clock });
  store.subscribe(s => {
    save(storage, s, clock());
    render();
  });
  // Another tab changed the data: take it, so two tabs never overwrite each other blindly.
  window.addEventListener('storage', e => {
    const next = fromStorageEvent(e);
    if (next) store.replace(next, { mutation: 'storage' });
  });
  store.run(matureLocks);
  if (source === 'seed') save(storage, store.getState(), clock());
  return { store, source };
}

/** Forget everything on this device and start again from the seed. */
export function wipe() {
  clear(storage);
  store.replace(createSeed(store.now()));
  save(storage, store.getState(), store.now());
}

function safeStorage() {
  try {
    const s = window.localStorage;
    s.getItem('finlo:probe');
    return s;
  } catch {
    return null; // private mode or blocked: run in memory
  }
}
