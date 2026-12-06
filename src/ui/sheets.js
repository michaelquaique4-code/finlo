/*
 * Bottom sheets. Spring driven, drag to dismiss, keyboard and screen-reader safe.
 *
 *   openSheet('goal', 'g-iphone')   runs the sheet's onOpen hook with the arg, then animates in
 *   closeSheet('goal')              animates out; the hook's onClose runs once it is gone
 *
 * Every sheet #sh-NAME is paired with an overlay #ov-NAME. While closed a sheet
 * is visibility:hidden and aria-hidden, so it is out of the tab order and the
 * accessibility tree. While open, focus is trapped inside the topmost sheet and
 * returned to whatever opened it on close. Escape closes the top sheet.
 */
import { spring, rubber, releaseVelocity, shouldDismiss, SPRINGS } from './motion.js';
import { prefersReducedMotion } from './dom.js';

const S = new Map(); // name -> { el, ovl, y, h, anim, open, returnFocus }
const hooks = Object.create(null);
const stack = []; // open sheet names, topmost last

const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])';

export function registerSheet(name, hook) {
  hooks[name] = hook;
}

export const isOpen = name => !!S.get(name)?.open;
export const openSheets = () => stack.slice();
export const topSheet = () => stack[stack.length - 1] || null;

function frame(st, y) {
  st.y = y;
  st.el.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)';
  const p = 1 - Math.min(1, Math.max(0, y / st.h));
  if (st.ovl) {
    st.ovl.style.opacity = p.toFixed(3);
    const b = (p * 5).toFixed(2) + 'px';
    st.ovl.style.backdropFilter = 'blur(' + b + ')';
    st.ovl.style.webkitBackdropFilter = 'blur(' + b + ')';
  }
}

function state(name) {
  let st = S.get(name);
  if (st) return st;
  const el = document.getElementById('sh-' + name);
  if (!el) return null;
  const h = el.offsetHeight || 400;
  st = { name, el, ovl: document.getElementById('ov-' + name), y: h, h, anim: null, open: false, returnFocus: null };
  S.set(name, st);
  return st;
}

function animate(st, opts) {
  st.anim?.stop();
  st.anim = spring({ from: st.y, ...opts, reduced: prefersReducedMotion(), onUpdate: v => frame(st, v), onRest: opts.onRest });
}

export function openSheet(name, arg) {
  const st = state(name);
  if (!st) return false;
  if (hooks[name]?.onOpen?.(arg) === false) return false; // hook refused (nothing to show)
  const wasOpen = st.open;
  if (!wasOpen) st.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  st.el.classList.add('open', 'live');
  st.el.removeAttribute('aria-hidden');
  st.ovl?.classList.add('show');
  st.h = st.el.offsetHeight || st.h;
  if (!wasOpen) st.y = Math.max(st.y, st.h);
  st.open = true;
  const i = stack.indexOf(name);
  if (i >= 0) stack.splice(i, 1);
  stack.push(name);
  st.el.style.zIndex = String(401 + stack.length * 2);
  if (st.ovl) st.ovl.style.zIndex = String(400 + stack.length * 2);
  frame(st, st.y);
  animate(st, { to: 0, velocity: 0, ...SPRINGS.sheetOpen });

  // Move focus into the sheet: the first field on desktop, otherwise the sheet itself,
  // so screen readers land in the dialog without popping a keyboard on phones.
  const field = st.el.querySelector('input:not([readonly]):not([type=range]),textarea,select');
  const fine = window.matchMedia('(pointer:fine)').matches;
  setTimeout(() => {
    if (!st.open) return;
    if (field && fine && !prefersReducedMotion()) field.focus({ preventScroll: true });
    else if (!st.el.contains(document.activeElement)) {
      st.el.setAttribute('tabindex', '-1');
      st.el.focus({ preventScroll: true });
    }
  }, prefersReducedMotion() ? 0 : 340);
  return true;
}

export function closeSheet(name, velocity = 0) {
  const st = S.get(name);
  if (!st || !st.open) return false;
  st.open = false;
  const i = stack.indexOf(name);
  if (i >= 0) stack.splice(i, 1);
  st.h = st.el.offsetHeight || st.h;
  animate(st, {
    to: st.h, velocity, ...SPRINGS.sheetClose,
    onRest() {
      st.el.classList.remove('open', 'live');
      st.el.setAttribute('aria-hidden', 'true');
      st.el.style.zIndex = '';
      if (st.ovl) {
        st.ovl.classList.remove('show');
        st.ovl.style.opacity = '';
        st.ovl.style.backdropFilter = '';
        st.ovl.style.webkitBackdropFilter = '';
        st.ovl.style.zIndex = '';
      }
      hooks[name]?.onClose?.();
    }
  });
  const back = st.returnFocus;
  st.returnFocus = null;
  if (back && document.contains(back) && !back.closest('[aria-hidden="true"]')) back.focus({ preventScroll: true });
  return true;
}

export function closeTopSheet() {
  const top = topSheet();
  return top ? closeSheet(top) : false;
}

export function closeAllSheets() {
  for (const name of stack.slice().reverse()) closeSheet(name);
}

/** The sheet name for an element inside one, or null. */
export function sheetOf(el) {
  const sh = el.closest('.bsh');
  return sh ? sh.id.replace(/^sh-/, '') : null;
}

function wireDrag(st) {
  const { el } = st;
  let drag = null;
  el.addEventListener('pointerdown', e => {
    if (e.button || !st.open) return;
    const body = el.querySelector('.sh-body');
    if (body && body.contains(e.target) && body.scrollTop > 0) return; // scroll first, like iOS
    if (e.target.closest('input,textarea,select,[type=range]')) return;
    st.h = el.offsetHeight || st.h;
    drag = { startY: e.clientY, baseY: st.y, samples: [[performance.now(), e.clientY]], moved: false, id: e.pointerId };
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return; // hysteresis, so taps stay taps
      drag.moved = true;
      st.anim?.stop();
      try { el.setPointerCapture(drag.id); } catch { /* pointer already gone */ }
    }
    let y = drag.baseY + dy;
    if (y < 0) y = -rubber(-y, st.h);
    frame(st, y);
    drag.samples.push([performance.now(), e.clientY]);
    if (drag.samples.length > 6) drag.samples.shift();
  });
  const release = () => {
    if (!drag) return;
    const { moved, samples } = drag;
    drag = null;
    if (!moved) return;
    st.justDragged = true;
    setTimeout(() => { st.justDragged = false; }, 0);
    const v = releaseVelocity(samples);
    if (shouldDismiss(st.y, v, st.h)) closeSheet(st.name, v); // velocity handoff: no seam
    else animate(st, { to: 0, velocity: v, ...SPRINGS.dragBack });
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  // A drag that started on a button should not also click it.
  el.addEventListener('click', e => { if (st.justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
}

function trapFocus(e) {
  if (e.key !== 'Tab') return;
  const top = topSheet();
  if (!top) return;
  const el = S.get(top).el;
  const items = [...el.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null || x === document.activeElement);
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export function initSheets() {
  for (const el of document.querySelectorAll('.bsh')) {
    const name = el.id.replace(/^sh-/, '');
    const st = state(name);
    el.setAttribute('aria-hidden', 'true');
    frame(st, st.h);
    st.ovl?.addEventListener('click', () => closeSheet(name));
    wireDrag(st);
  }
  document.addEventListener('keydown', trapFocus);
  window.addEventListener('resize', () => {
    for (const st of S.values()) {
      const h = st.el.offsetHeight || st.h;
      st.h = h;
      if (!st.open) frame(st, h);
    }
  });
}
