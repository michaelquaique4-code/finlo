/*
 * Screen router. One .scr is active at a time.
 *
 *   navTo(tab)   switch main tab; clears the back stack
 *   go(id)       push a sub-screen (notifications, bills...) onto the back stack
 *   goBack()     pop, or fall back to the current tab
 *
 * Inactive screens are inert, so keyboard and screen-reader users only ever
 * reach what is on screen. Scroll position is remembered per screen.
 */
import { $, $$, prefersReducedMotion } from './dom.js';

export const MAIN = ['home', 'send', 'save', 'insights', 'profile'];
export const PRE_APP = ['onboard', 'auth', 'pin', 'welcome'];

/** Status bar colours per screen, matching each screen's header. */
const STATUS = {
  onboard: ['var(--fd)', 'white'], auth: ['var(--fd)', 'white'], pin: ['var(--forest)', 'white'], welcome: ['var(--fd)', 'white'],
  home: ['var(--fm)', 'white'], send: ['var(--white)', 'var(--ink)'], save: ['var(--fd)', 'white'], insights: ['var(--ink)', 'white'],
  profile: ['var(--fm)', 'white'], notif: ['var(--white)', 'var(--ink)'], forex: ['#14142a', 'white'], bills: ['var(--white)', 'var(--ink)'],
  card: ['var(--white)', 'var(--ink)'], request: ['var(--white)', 'var(--ink)'], txhistory: ['var(--white)', 'var(--ink)']
};

const nav = { cur: null, ctab: 'home', hist: [] };
const scrollMem = Object.create(null);
const enterHooks = Object.create(null);
const changeListeners = new Set();

export const current = () => nav.cur;
export const currentTab = () => nav.ctab;
export const history = () => nav.hist.slice();

/** Run fn(prevScreen) every time screen `id` becomes active. */
export function onEnter(id, fn) {
  (enterHooks[id] ||= []).push(fn);
}

export function onChange(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

const HEX = { 'var(--fd)': '#0F2218', 'var(--forest)': '#1B3A2E', 'var(--fm)': '#244D3C', 'var(--white)': '#FFFFFF', 'var(--ink)': '#0E1614' };

function applyStatus(id) {
  const [bg, cl] = STATUS[id] || ['var(--white)', 'var(--ink)'];
  const sb = $('sbar');
  if (sb) {
    sb.style.background = bg;
    sb.style.color = cl;
  }
  // On a phone the real status bar takes the same colour as the screen header.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', HEX[bg] || bg);
}

function showScreen(id) {
  const el = $('scr-' + id);
  if (!el) return false;
  const prev = nav.cur;
  if (prev === id) return true;
  const prevEl = prev ? $('scr-' + prev) : null;
  if (prevEl) {
    const sc = prevEl.querySelector('.scroll');
    if (sc) scrollMem[prev] = sc.scrollTop;
  }
  for (const s of $$('.scr')) {
    const on = s === el;
    s.classList.toggle('active', on);
    s.style.zIndex = on ? '1' : '0';
    s.inert = !on;
    if (on) s.removeAttribute('aria-hidden');
    else s.setAttribute('aria-hidden', 'true');
  }
  nav.cur = id;
  applyStatus(id);
  $('bnav')?.classList.toggle('hide', PRE_APP.includes(id));
  for (const b of $$('.stab')) {
    const on = b.getAttribute('data-arg') === id;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  }
  const sc = el.querySelector('.scroll');
  if (sc) sc.scrollTop = scrollMem[id] || 0;
  for (const fn of enterHooks[id] || []) fn(prev);
  for (const fn of changeListeners) fn(id, prev);
  return true;
}

/** Slide a main tab in from the side it sits on in the tab bar. */
function slideFrom(prev, next) {
  const from = MAIN.indexOf(prev), to = MAIN.indexOf(next);
  const el = $('scr-' + next);
  if (!el || prefersReducedMotion() || from < 0 || to < 0 || from === to) return;
  el.style.transition = 'none';
  el.style.transform = 'translateX(' + (to > from ? 18 : -18) + 'px)';
  requestAnimationFrame(() => {
    el.style.transition = 'opacity .26s cubic-bezier(.4,0,.2,1),transform .34s cubic-bezier(.34,1.2,.64,1)';
    el.style.transform = 'translateX(0)';
  });
}

export function navTo(tab) {
  if (!MAIN.includes(tab)) return go(tab);
  const prev = nav.cur;
  nav.hist = [];
  nav.ctab = tab;
  for (const t of MAIN) {
    const b = $('nb-' + t);
    if (!b) continue;
    b.classList.toggle('on', t === tab);
    b.classList.toggle('off', t !== tab);
    if (t === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  showScreen(tab);
  slideFrom(prev, tab);
  return true;
}

export function go(id) {
  if (MAIN.includes(id)) return navTo(id);
  if (!PRE_APP.includes(id) && nav.cur && nav.cur !== id && !PRE_APP.includes(nav.cur)) nav.hist.push(nav.cur);
  return showScreen(id);
}

export function goBack() {
  const prev = nav.hist.pop();
  if (prev) return showScreen(prev);
  return navTo(nav.ctab);
}

/** Leave the app: clear the back stack and show a pre-app screen. */
export function resetTo(id) {
  nav.hist = [];
  nav.ctab = 'home';
  return showScreen(id);
}

export const isSubScreen = () => !!nav.cur && !MAIN.includes(nav.cur) && !PRE_APP.includes(nav.cur);
