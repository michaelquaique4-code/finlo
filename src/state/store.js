/*
 * The store holds the one copy of app state and runs mutations against it.
 *
 *   store.run(mutation, input) -> result
 *
 * A successful mutation (result.ok !== false) notifies subscribers, which is
 * how persistence and rendering happen. Failed mutations change nothing and
 * notify nobody. This keeps the old contract ("mutate, then renderAll") but
 * makes it impossible to forget the second half.
 */
export function createStore(initial, { now = () => Date.now(), rand = Math.random, makeId } = {}) {
  let state = initial;
  const listeners = new Set();
  let seq = 0;
  const id = makeId || (prefix => (prefix || 'x') + Date.now().toString(36) + (++seq).toString(36) + Math.floor(rand() * 1296).toString(36).padStart(2, '0'));

  function emit(meta) {
    for (const fn of [...listeners]) fn(state, meta);
  }

  return {
    getState: () => state,

    /** Run a mutation. ctx gives it the time, ids and randomness, so tests can pin them. */
    run(mutation, input = {}) {
      const result = mutation(state, input, { now: now(), id, rand }) ?? { ok: true };
      if (result.ok !== false) emit({ mutation: mutation.name, result });
      return result;
    },

    /** Swap in a whole new state, for example one loaded from another tab. */
    replace(next, meta = { mutation: 'replace' }) {
      state = next;
      emit(meta);
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    now
  };
}
