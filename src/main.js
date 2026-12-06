/* Entry point: styles, wiring, boot. */
import './styles/base.css';
import './styles/screens-main.css';
import './styles/screens-sub.css';
import './styles/sheets.css';
import './styles/quality.css';
import './styles/additions.css';

import { setText, prefersReducedMotion } from './ui/dom.js';
import { initActions, registerActions, registerInputs } from './ui/actions.js';
import { initSheets, openSheet, closeSheet, closeTopSheet, sheetOf } from './ui/sheets.js';
import { initFeedback, toast } from './ui/feedback.js';
import { initPress } from './ui/press.js';
import { go, goBack, navTo, onEnter, isSubScreen, resetTo } from './ui/router.js';
import { initConnectivity, retrySync } from './ui/connectivity.js';
import { initApp, addRenderer, render, getState, now, ui, run } from './app.js';
import * as mutations from './state/mutations.js';
import { timeLabel } from './lib/format.js';

import * as entry from './screens/entry.js';
import * as home from './screens/home.js';
import * as send from './screens/send.js';
import * as save from './screens/save.js';
import * as insights from './screens/insights.js';
import * as profile from './screens/profile.js';
import * as notifications from './screens/notifications.js';
import * as forex from './screens/forex.js';
import * as bills from './screens/bills.js';
import * as card from './screens/card.js';
import * as request from './screens/request.js';
import * as history from './screens/history.js';

const SCREENS = [entry, home, send, save, insights, profile, notifications, forex, bills, card, request, history];

registerActions({
  go: id => go(id),
  'nav-to': tab => navTo(tab),
  'go-back': () => goBack(),
  'open-sheet': name => openSheet(name),
  'close-sheet': name => closeSheet(name),
  toast: msg => toast(msg, 'ℹ️'),
  'retry-sync': retrySync
});
for (const s of SCREENS) {
  if (s.actions) registerActions(s.actions);
  if (s.inputs) registerInputs(s.inputs);
}

function boot() {
  const { source } = initApp();
  initSheets();
  initFeedback();
  initPress();
  initActions({
    closeSheetOf: el => { const n = sheetOf(el); if (n) closeSheet(n); },
    escape: e => {
      if (closeTopSheet()) return true;
      if (isSubScreen() && !e.target.closest?.('input,textarea')) { goBack(); return true; }
      return false;
    }
  });
  home.injectErrorBox();
  for (const s of SCREENS) {
    s.init?.();
    if (s.render) addRenderer(s.render);
  }
  addRenderer((_s, t) => setText('sbar-time', timeLabel(t)));

  let firstHome = true;
  onEnter('home', () => {
    if (firstHome) { firstHome = false; home.skeleton(prefersReducedMotion()); }
    home.onEnter(getState(), now());
  });
  onEnter('insights', () => insights.onEnter(getState(), now()));
  onEnter('txhistory', () => {
    ui.filter = ui.pendingFilter || 'all';
    ui.pendingFilter = null;
    ui.historyLimit = 30;
    render();
  });

  render();
  if (getState().session.onboarded) navTo('home');
  else resetTo('onboard');
  initConnectivity();
  setInterval(render, 30_000); // the clock, greeting and "today" move on their own

  if (new URLSearchParams(location.search).has('debug')) {
    window.__finlo = { getState, run, mutations, ui, render, go, navTo, openSheet, closeSheet, source };
    window.__finloGo = go;
    window.__finloOpenSheet = name => openSheet(name.replace(/^sh-/, ''));
    window.__finloCloseSheet = name => closeSheet(name.replace(/^sh-/, ''));
  }

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support is a bonus, not a requirement */ });
  }
}

boot();

