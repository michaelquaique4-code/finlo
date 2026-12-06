/* Profile and settings, transaction limits, payment QR, sign out, reset. */
import { $, setText, copyText } from '../ui/dom.js';
import { toast, warn, dangerConfirm } from '../ui/feedback.js';
import { closeSheet, registerSheet, isOpen, closeAllSheets } from '../ui/sheets.js';
import { ui, run, getState, now as clockNow, render as renderAll } from '../app.js';
import { toggleSetting, setDailyLimit, signOut, resetData } from '../state/mutations.js';
import { txStats, todayOut } from '../state/selectors.js';
import { LIMITS } from '../data/catalog.js';
import { ghs, money, compact } from '../lib/format.js';
import { leaveApp } from './entry.js';

const TOGGLES = { biometrics: ['tgl-bio', 'Face ID and fingerprint'], push: ['tgl-notif', 'Push notifications'], emailReceipts: ['tgl-email', 'Email receipts'] };

export function render(state, now) {
  const u = state.user;
  setText('p-av', u.initials);
  setText('p-name', u.name);
  setText('p-handle', u.handle + ' · ' + u.phone);
  const st = txStats(state);
  setText('f-stat-tx', st.count);
  setText('f-stat-goals', state.goals.length);
  setText('f-stat-sent', compact(st.total));
  for (const [key, [id]] of Object.entries(TOGGLES)) {
    const on = !!state.settings[key];
    $(id).classList.toggle('off', !on);
    $(id).setAttribute('aria-checked', String(on));
  }
  setText('f-limit-sval', ghs(state.main.dailyLimit, 0) + '/day');
  setText('qr-handle', u.handle);
  setText('qr-link', payLink(u).replace('https://', ''));
  if (isOpen('limits')) limitPreview(ui.limitDraft ?? state.main.dailyLimit, now);
}

const payLink = u => 'https://finlo.app/pay/' + u.handle.replace(/^@/, '');

function toggle(key) {
  const r = run(toggleSetting, { key });
  if (r.ok) toast(TOGGLES[key][1] + (r.value ? ' turned on' : ' turned off'));
}

/* ---------- limits ---------- */

function limitPreview(v, now = clockNow()) {
  const n = Math.round(Number(v));
  ui.limitDraft = n;
  const used = todayOut(getState(), now);
  setText('limit-val', money(n, 0));
  $('limit-slider').value = n;
  $('limit-slider').setAttribute('aria-valuetext', 'GHS ' + money(n, 0) + ' a day');
  setText('f-limit-today', ghs(used, 0) + ' used today' + (n > LIMITS.verificationAbove ? ' · above GHS 10,000 needs verification' : ''));
}

function saveLimit() {
  const r = run(setDailyLimit, { amount: ui.limitDraft });
  if (!r.ok) { warn(r.error); return; }
  closeSheet('limits');
  if (r.needsVerification) toast('Limit raised to ' + ghs(r.limit, 0) + '. We will ask you to verify your ID.', '🛡️');
  else toast('Daily limit set to ' + ghs(r.limit, 0));
}

/* ---------- sign out and reset ---------- */

function confirmSignOut() {
  dangerConfirm({
    icon: '↩️', title: 'Sign out of Finlo?',
    body: 'You will need your phone number and PIN to sign back in. Your savings goals and auto-save schedules keep running while you are signed out.',
    confirmLabel: 'Sign out',
    onConfirm() {
      run(signOut);
      closeAllSheets();
      toast('Signed out');
      leaveApp();
    }
  });
}

function confirmReset() {
  dangerConfirm({
    icon: '↺', title: 'Reset demo data?',
    body: 'Your balance, goals, locked savings, requests and history go back to the starting demo data. Your name and phone number stay. This cannot be undone.',
    confirmLabel: 'Reset balance, goals and history',
    onConfirm() {
      run(resetData);
      renderAll();
      toast('Demo data reset');
    }
  });
}

async function copyPayLink() {
  const ok = await copyText(payLink(getState().user));
  toast(ok ? 'Payment link copied' : 'Copy failed. Your link is ' + payLink(getState().user).replace('https://', ''), ok ? '🔗' : '⚠️');
}

export const actions = {
  'toggle-setting': toggle,
  'save-limit': saveLimit,
  'confirm-sign-out': confirmSignOut,
  'reset-demo': (_a, el) => { closeSheet('more'); setTimeout(confirmReset, el ? 200 : 0); },
  'copy-pay-link': copyPayLink
};

export const inputs = {
  'update-limit': v => limitPreview(v)
};

export function init() {
  registerSheet('limits', {
    onOpen() { limitPreview(getState().main.dailyLimit); },
    onClose() { ui.limitDraft = null; }
  });
}
