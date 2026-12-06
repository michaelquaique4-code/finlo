# Finlo

A mobile money wallet for Ghana: send, save, pay bills, convert currency and see
where your money goes, in GHS.

This is a working front end with on-device persistence. It started as a single-file
prototype and is now a modular Vite app with unit and browser tests. There is no
server yet; see "What is not real yet" below.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173. On a phone-sized window the app fills the screen; on a
desktop it shows inside a phone frame with tabs above it to jump to any screen.

The first launch walks through onboarding and account creation. Your data is saved in
this browser, so a reload keeps your balance, goals and history. "More, Reset demo
data" puts the money back to the start.

Add `?debug` to the URL to get `window.__finlo` in the console (state, mutations,
navigation).

## Test it

```bash
npm test          # unit tests: money maths, selectors, mutations, persistence, motion
npm run e2e       # Playwright: onboarding, sending, offline queue, goals, bills...
npm run check     # unit, build, e2e
```

## Build it

```bash
npm run build     # static site in dist/
npm run preview   # serve the build on :4173
```

The build is a static site. Production builds register a service worker so the app
opens offline after the first visit.

## How it is put together

See [CLAUDE.md](CLAUDE.md) for the architecture, the state contract, the motion
parameters and the design conventions. In short: markup declares `data-action`,
actions run mutations against one store, and every number on screen is re-derived
from that store by pure selectors.

## What is not real yet

- No server. Money moves inside this browser only.
- The PIN is not stored or checked. That belongs on the server.
- Exchange rates are fetched live in the browser from open.er-api.com (published once
  a day, no key), cached on the device, and fall back to bundled sample rates, labelled
  as such, when they cannot be fetched. A production build should take rates from the
  server or a paid provider.
- A few buttons show a short note instead of acting (Face ID, disputes, rate alerts,
  sending abroad, help and live chat), because they need a partner or a backend.
