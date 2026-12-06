# Finlo

Mobile money app for Ghana and West Africa: a GHS wallet to send, save, pay bills,
convert currency and see where money goes. Vite + vanilla ES modules, no framework.
State persists in `localStorage`; there is no server yet.

```
npm install
npm run dev        # http://localhost:5173  (add ?debug for window.__finlo)
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright, builds and serves on :4173)
npm run check      # all of the above, the bar before committing
```

Brand: forest green `#244D3C`, amber gold `#E8A020`, warm cream `#F5F0E8`.
Typeface: DM Sans only, at every weight. No serif anywhere, deliberately.
Currency is GHS throughout. Market context is Ghana (MTN MoMo, ECG, DStv, GhIPSS).

---

## Architecture

```
index.html              all screens and sheets as markup; no inline handlers
src/main.js             entry: imports CSS in order, registers actions, boots
src/app.js              the store, persistence, view state (ui), render loop
src/state/
  seed.js               starting data, every timestamp relative to "now"
  selectors.js          pure (state, now) -> numbers. All derived figures live here
  mutations.js          the only code that changes state. Validate, then write
  store.js              run(mutation, input) -> result; notifies on success only
  persist.js            versioned localStorage save/load, migrations, cross-tab
src/data/catalog.js     static reference data: limits, billers, currencies, lock plans
src/data/rates.js       live exchange rates: fetch, validate, cache, fall back to catalog
src/lib/format.js       money, dates, names, Ghana phone numbers. Pure
src/ui/
  actions.js            delegated data-action / data-input handling, Enter/Space/Escape
  sheets.js             spring sheets, drag to dismiss, focus trap and restore
  router.js             screens, back stack, status bar colour, scroll memory, inert
  motion.js             spring solver, momentum projection, rubber band. Pure, tested
  feedback.js           toast, undoable snackbar, destructive confirm
  press.js              pointer-down press feedback
  connectivity.js       offline banner, pending queue sync
  dom.js                tiny helpers; esc() for every interpolated string
src/screens/*.js        one module per screen: render(state, now), actions, init()
src/styles/*.css        base, screens-main, screens-sub, sheets, quality, additions
tests/unit              Vitest: format, selectors, mutations, store, motion, views
tests/e2e               Playwright: real flows in a real browser
public/                 icon, manifest, service worker (production only)
```

### The contract

```
click [data-action] -> action -> run(mutation, input) -> store emits -> save + render()
```

- **Store state** (`getState()`) is what would live on a server: money, contacts,
  transactions, goals, locks, notifications, requests, settings, card, user, session.
- **View state** (`ui` in `app.js`) only matters while the page is open: send step,
  insights period, history filter, which goal a sheet shows.
- **Nothing writes a figure to the DOM except a renderer**, and renderers are
  functions of `(state, now)` that may read `ui`. `render()` runs them all. Renderers
  use `setText`/`setHTML`, which skip the DOM when output is unchanged, so rendering
  everything on every change is cheap and keeps focus stable.
- **Mutations** take `(state, input, ctx)` and return `{ ok: true, ... }` or
  `{ ok: false, error, field }` where `error` is finished UI copy. They check
  everything before writing, so a failure never leaves state half-changed. `ctx`
  supplies `now`, `id()` and `rand()`, which is what makes them testable.
- **`preflight(mutation, input)`** runs a mutation on a copy to ask "would this
  work?" without changing anything. The send flow uses it for live amount hints, so
  the hint and the real transfer can never disagree.
- **Undo** is a receipt: reversible mutations return `undo: {...}` and
  `undoGoalMove(state, receipt)` reverses that exact transaction.

### Markup conventions

- `data-action="name"` with `data-arg="x"` or `data-args='[...]'` calls
  `actions[name](arg, el, event)`. `data-dismiss` closes the enclosing sheet first.
  `data-input="name"` calls `inputs[name](value, el, event)` on input.
- Action names are global and must be unique; `registerActions` throws on duplicates.
- Every sheet `#sh-NAME` is paired with an overlay `#ov-NAME`. `openSheet(name, arg)`
  runs the sheet's `onOpen(arg)` hook (return `false` to refuse), `closeSheet(name)`
  runs `onClose` after it has left.
- Any element with `role="button"`, `role="switch"` or `role="tab"` that is not a
  native button gets Enter/Space from `actions.js`, including rows rendered later.
- Inactive screens are `inert`. Closed sheets are `visibility:hidden` + `aria-hidden`.
  Do not remove either; they keep hidden UI out of the tab order.

### Data rules

- `amt` is signed (negative is money out) and every stored amount is rounded to the
  pesewa with `round2` at the mutation boundary.
- `type` is `card | sent | received | bill | savings` and drives history filters.
  `cat` is the display category and drives insights.
- **Spending** (`isSpend`) is money out that is not Savings. Moving money into your own
  goals or locks is not spending and does not count against the budget or daily limit.
- **Total saved** includes goal balances and locked principal.
- Single transfer cap GHS 2,000, daily limit adjustable GHS 500 to 20,000 (above
  10,000 needs verification), lock minimum GHS 50. All in `LIMITS`.
- Windows: the home spending strip and budget are fixed at 30 days. Insights follows
  the Week/Month/Year pill (7, 30, 365 days), including the comparison and top merchant.
- The donut is generated SVG from category totals. Never hardcode arc lengths.

### Persistence

Saved under `finlo:state` as `{ version, savedAt, state }`. When the shape changes,
bump `SCHEMA_VERSION` in `seed.js` and add a step to `MIGRATIONS` in `persist.js`.
Unreadable, invalid or newer-version data falls back to a fresh seed rather than
breaking. Another tab's save is picked up through the `storage` event. Locks that
matured while the app was closed pay out on boot (`matureLocks`).

---

## Motion

Apple's parameterisation: damping ratio and response, not mass and stiffness.
`spring({from, to, velocity, damping, response, restDist, restVel, onUpdate, onRest})`
in `ui/motion.js`, substepped semi-implicit Euler at 240Hz, frames clamped to 1/30s.

| Interaction | damping | response |
|---|---|---|
| Sheet open | 0.86 | 0.34 |
| Sheet close | 1.0 | 0.26 |
| Drag release, spring back | 0.86 | 0.34 |

Sheets drag 1:1 with 6px hysteresis, only when `.sh-body` is scrolled to the top.
Past open meets rubber-band resistance. Release projects momentum with
`(v/1000) * d / (1 - d)`, `d = 0.998`; it dismisses past 40% of the height or above
850px/s, and the release velocity is handed to the spring so there is no seam.

Do not put CSS transitions on sheet `transform`. The spring owns it.
Press feedback fires on `pointerdown` and cancels past 10px of movement.

---

## Conventions

These are settled decisions. Keep them unless there is a reason to change.

- **DM Sans only.** No serif, anywhere. Monospace is allowed for transaction
  references and card digits where figures need to align.
- **No en dashes or em dashes** in any UI copy or any output. Use commas, periods
  or parentheses.
- **Fixed position nav by default.** Sticky or fixed nav and CTA elements.
- **44px minimum touch targets.** Achieved with `::after` hit-area expansion so the
  visual size does not change. Do not shrink them.
- **`:focus-visible` rings are required.**
- **Reduced motion cross-fades**, it does not remove motion. Do not reintroduce a
  blanket `transition: none`.
- **Buttons name outcomes**, not mechanics. "Lock my money", not "Submit".
- **Destructive actions state the specific consequence**, or offer undo instead of
  a confirmation. Prefer undo for anything reversible.
- **Errors say what to do next**, in the place the problem is: inline under auth
  fields, in the amount hint on send, `aria-invalid` on the field.
- Translucent material (`backdrop-filter`) is only on sheets and the scrim.
- Under 500px wide the phone frame and stage tabs go away and the app fills the
  screen, respecting safe areas. Above that it shows in the phone frame.
- Every string from state goes through `esc()` before it reaches `innerHTML`.

The `ui-ux-essentials` skill on this account holds the full quality bar and a ship
checklist. Run that checklist before calling any screen done.

---

## State of play

Done: everything the prototype did, now modular and data-driven (contacts, billers,
currencies, notifications, card transactions, recent bills, top merchant and category
detail all come from state, not markup). Persistence, account creation with
validation, sign in, sign out, PIN change, real goal top-up and withdraw with exact
undo, goal pause, locked savings that mature, bill tokens and notifications, requests,
bill splitting to the pesewa, forex between any two currencies, history paging and CSV
export, receipts, offline queue that syncs, full-bleed mobile layout, installable PWA.

Not done, and needs decisions before it can be:

- **Backend.** The store shape is the API contract; each mutation maps to an endpoint.
  `connectivity.js` is where queued transfers would be replayed.
- **Real auth and PIN.** The PIN is never stored or checked in this build; that has
  to happen server-side. Sign in accepts any valid Ghana mobile number.
- **Rates** come live from open.er-api.com in the browser (`data/rates.js`), cached
  under `finlo:rates`, refreshed hourly at most, with catalog rates as a labelled
  fallback. The day change only shows once two published days have been seen.
  Tests never hit the network: the e2e fixture routes the request (`rates` option).
- Placeholder toasts remain for things that need a partner or a backend: Face ID,
  forgot PIN, disputes, rate alerts, scheduled bills, sending abroad, help and chat.
