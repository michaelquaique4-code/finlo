/*
 * Feedback surfaces: toast, undoable snackbar, destructive confirm.
 *
 * Rules from the design notes:
 *   - reversible actions get an undo window, not a fire-and-forget toast
 *   - destructive actions say exactly what will happen, on the button itself
 */
import { $ } from './dom.js';
import { openSheet, closeSheet, registerSheet } from './sheets.js';

let toastTimer = 0;

export function toast(msg, ico = '✓') {
  const el = $('toast');
  if (!el) return;
  $('toast-msg').textContent = msg;
  $('toast-ico').textContent = ico;
  hideUndo();
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2700);
}

export const warn = msg => toast(msg, '⚠️');

/* ---------- undo ---------- */

const CIRC = 62.8;
let undoTimer = 0, undoRaf = 0, undoFn = null;

export function hideUndo() {
  $('undobar')?.classList.remove('show');
  clearTimeout(undoTimer);
  cancelAnimationFrame(undoRaf);
  undoFn = null;
}

/** Show msg with an Undo button for ms. onUndo runs if it is pressed in time. */
export function undoable(msg, onUndo, ms = 5000) {
  const bar = $('undobar');
  if (!bar) { toast(msg); return; }
  hideUndo();
  $('toast')?.classList.remove('show');
  $('undo-msg').textContent = msg;
  undoFn = onUndo;
  bar.classList.add('show');
  const arc = $('undo-arc');
  const t0 = performance.now();
  const run = () => {
    const p = Math.min(1, (performance.now() - t0) / ms);
    arc.style.strokeDashoffset = (CIRC * p).toFixed(2);
    if (p < 1) undoRaf = requestAnimationFrame(run);
  };
  run();
  undoTimer = setTimeout(hideUndo, ms);
}

/* ---------- destructive confirmation ---------- */

let pending = null;

/**
 * Ask before doing something that cannot be taken back.
 * { icon, title, body, confirmLabel, onConfirm }
 */
export function dangerConfirm(opts) {
  pending = opts;
  $('cd-ico').textContent = opts.icon || '⚠️';
  $('cd-title').textContent = opts.title;
  $('cd-body').textContent = opts.body;
  $('cd-confirm').textContent = opts.confirmLabel;
  openSheet('danger');
}

export function initFeedback() {
  $('undo-btn')?.addEventListener('click', () => {
    const f = undoFn;
    hideUndo();
    f?.();
  });
  $('cd-confirm')?.addEventListener('click', () => {
    const p = pending;
    pending = null;
    closeSheet('danger');
    if (p?.onConfirm) setTimeout(p.onConfirm, 180); // let the sheet leave first
  });
  registerSheet('danger', { onClose() { pending = null; } });
}
