/*
 * Getting in: onboarding slides, create account / sign in, PIN, welcome.
 *
 * PIN modes:
 *   create   new account: enter, confirm, then the welcome screen
 *   signin   returning: enter your PIN, then home
 *   change   from Profile or Card: new PIN, confirm, then back where you came from
 *
 * The PIN itself is never stored in this build. Checking it belongs on the
 * server; see the README.
 */
import { $, $$, setText, fieldError } from '../ui/dom.js';
import { go, navTo, resetTo, current } from '../ui/router.js';
import { toast, warn } from '../ui/feedback.js';
import { ui, run, getState } from '../app.js';
import { createAccount, signIn, completeOnboarding } from '../state/mutations.js';

const SLIDES = 3;

function renderOnboarding() {
  $$('.ob-slide').forEach((s, i) => {
    s.classList.toggle('active', i === ui.ob);
    s.setAttribute('aria-hidden', i === ui.ob ? 'false' : 'true');
  });
  $$('.od').forEach((d, i) => d.classList.toggle('a', i === ui.ob));
  setText('ob-btn', ui.ob === SLIDES - 1 ? 'Create account' : 'Get started');
}

export function resetOnboarding() {
  ui.ob = 0;
  $$('.ob-slide').forEach(s => s.classList.remove('exiting'));
  renderOnboarding();
}

function obNext() {
  if (ui.ob >= SLIDES - 1) {
    setAuthTab('cr');
    go('auth');
    return;
  }
  const slides = $$('.ob-slide');
  const leaving = slides[ui.ob];
  leaving.classList.add('exiting');
  setTimeout(() => leaving.classList.remove('exiting'), 440);
  ui.ob++;
  renderOnboarding();
}

function setAuthTab(t) {
  ui.authTab = t;
  for (const x of ['cr', 'si']) {
    const tab = $('atab-' + x), panel = $('ap-' + x);
    tab.classList.toggle('on', x === t);
    tab.setAttribute('aria-selected', String(x === t));
    tab.tabIndex = x === t ? 0 : -1;
    panel.classList.toggle('show', x === t);
    panel.hidden = x !== t;
  }
  setText('auth-submit', t === 'cr' ? 'Create account' : 'Continue');
  for (const id of ['fn', 'fp', 'fe', 'sp']) fieldError(id, '');
}

const FIELD = { name: 'fn', phone: 'fp', email: 'fe' };

function submitAuth(e) {
  e.preventDefault();
  for (const id of ['fn', 'fp', 'fe', 'sp']) fieldError(id, '');
  if (ui.authTab === 'cr') {
    const r = run(createAccount, { name: $('fn').value, phone: $('fp').value, email: $('fe').value });
    if (!r.ok) {
      const id = FIELD[r.field] || 'fn';
      fieldError(id, r.error);
      $(id).focus();
      return;
    }
    startPin('create');
  } else {
    const r = run(signIn, { phone: $('sp').value });
    if (!r.ok) {
      fieldError('sp', r.error);
      $('sp').focus();
      return;
    }
    startPin('signin');
  }
}

/* ---------- PIN ---------- */

const PIN_COPY = {
  create: { mode: 'Create PIN', enter: ['Create your PIN', 'This PIN authorises every transaction'], confirm: ['Confirm your PIN', 'Enter it one more time'] },
  change: { mode: 'Change PIN', enter: ['Choose a new PIN', 'Four digits you have not used before'], confirm: ['Confirm your new PIN', 'Enter it one more time'] },
  signin: { mode: 'Sign in', enter: ['Enter your PIN', 'Welcome back'], confirm: ['Enter your PIN', 'Welcome back'] }
};

export function startPin(mode) {
  ui.pin = { mode, phase: 'enter', value: '', first: '', busy: false, returnTo: mode === 'change' ? current() : null };
  renderPin();
  go('pin');
}

function renderPin(err = false) {
  const p = ui.pin, copy = PIN_COPY[p.mode];
  setText('pin-mode', copy.mode);
  setText('pin-title', copy[p.phase][0]);
  setText('pin-sub', copy[p.phase][1]);
  $('scr-pin').setAttribute('aria-label', copy.mode);
  for (let i = 0; i < 4; i++) {
    const d = $('pd' + i);
    d.classList.toggle('filled', i < p.value.length);
    d.classList.toggle('err', err);
  }
  $('pindots').setAttribute('aria-label', p.value.length + ' of 4 digits entered');
}

function pinKey(d) {
  const p = ui.pin;
  if (p.busy || p.value.length >= 4) return;
  p.value += d;
  renderPin();
  if (p.value.length === 4) {
    p.busy = true;
    setTimeout(handlePin, 280);
  }
}

function pinDel() {
  const p = ui.pin;
  if (p.busy || !p.value) return;
  p.value = p.value.slice(0, -1);
  renderPin();
}

function handlePin() {
  const p = ui.pin;
  if (p.mode === 'signin') {
    p.busy = false;
    finishSignIn();
    return;
  }
  if (p.phase === 'enter') {
    if (/^(\d)\1{3}$/.test(p.value) || '0123456789'.includes(p.value) || '9876543210'.includes(p.value)) {
      renderPin(true);
      warn('Pick a PIN that is harder to guess');
      setTimeout(() => { p.value = ''; p.busy = false; renderPin(); }, 900);
      return;
    }
    p.first = p.value;
    p.value = '';
    p.phase = 'confirm';
    p.busy = false;
    renderPin();
    return;
  }
  if (p.value === p.first) {
    toast(p.mode === 'change' ? 'PIN changed' : 'PIN set');
    setTimeout(() => {
      const { mode, returnTo } = p;
      ui.pin = { mode: 'create', phase: 'enter', value: '', first: '', busy: false };
      renderPin();
      if (mode === 'change') go(returnTo || 'profile');
      else go('welcome');
    }, 500);
  } else {
    renderPin(true);
    warn('Those PINs did not match. Start again.');
    setTimeout(() => {
      p.value = ''; p.first = ''; p.phase = 'enter'; p.busy = false;
      renderPin();
    }, 900);
  }
}

function pinBack() {
  const mode = ui.pin.mode;
  if (ui.pin.phase === 'confirm') {
    ui.pin.phase = 'enter';
    ui.pin.value = '';
    ui.pin.first = '';
    renderPin();
    return;
  }
  if (mode === 'change') go(ui.pin.returnTo || 'profile');
  else go('auth');
}

function finishSignIn() {
  run(completeOnboarding);
  ui.pin = { mode: 'create', phase: 'enter', value: '', first: '', busy: false };
  renderPin();
  navTo('home');
  toast('Welcome back, ' + getState().user.first, '👋');
}

function enterApp() {
  run(completeOnboarding);
  navTo('home');
  toast('Welcome to Finlo, ' + getState().user.first + '!', '👋');
}

export function render(state) {
  setText('wlc-name', state.user.first + '!');
}

export function leaveApp() {
  resetOnboarding();
  setAuthTab('cr');
  resetTo('onboard');
}

export const actions = {
  'ob-next': obNext,
  'set-auth-tab': setAuthTab,
  'go-sign-in': () => { setAuthTab('si'); go('auth'); },
  'p-key': pinKey,
  'p-del': pinDel,
  'pin-back': pinBack,
  'enter-app': enterApp,
  'change-pin': () => startPin('change')
};

export function init() {
  $('auth-form').addEventListener('submit', submitAuth);
  // Arrow keys move between the two auth tabs, as the tab pattern expects.
  $('scr-auth').querySelector('[role=tablist]').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = ui.authTab === 'cr' ? 'si' : 'cr';
    setAuthTab(next);
    $('atab-' + next).focus();
  });
  // Typing digits works on the PIN screen with a keyboard too.
  document.addEventListener('keydown', e => {
    if (!$('scr-pin').classList.contains('active') || e.target.closest('input,textarea')) return;
    if (/^\d$/.test(e.key)) pinKey(e.key);
    else if (e.key === 'Backspace') pinDel();
  });
  renderOnboarding();
  setAuthTab('cr');
  renderPin();
}
