/* Small DOM helpers. Rendering builds HTML strings; everything interpolated goes through esc(). */

export const $ = id => document.getElementById(id);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(x) {
  return String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function setText(id, v) {
  const el = $(id);
  if (el && el.textContent !== String(v)) el.textContent = v;
  return el;
}

export function setHTML(id, html) {
  const el = $(id);
  if (el && el.innerHTML !== html) el.innerHTML = html;
  return el;
}

export function setAttr(id, name, v) {
  const el = $(id);
  if (el) el.setAttribute(name, v);
  return el;
}

/** Attribute string for a data-action with one argument. */
export function action(name, arg) {
  return 'data-action="' + esc(name) + '"' + (arg === undefined ? '' : ' data-arg="' + esc(arg) + '"');
}

/** Show or clear an inline error under a field, and mark the field invalid for screen readers. */
export function fieldError(inputId, message) {
  const input = $(inputId);
  const err = $(inputId + '-err');
  if (err) err.textContent = message || '';
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Copy text, falling back quietly where the clipboard API is unavailable. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
