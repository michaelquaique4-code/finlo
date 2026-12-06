/*
 * Delegated event handling. Markup declares intent, this file routes it:
 *
 *   data-action="name"      run actions[name] on click
 *   data-arg="x"            passed as the first argument (a string)
 *   data-args='["a",1]'     or a JSON array, passed instead of data-arg
 *   data-dismiss            close the enclosing sheet before running the action
 *   data-input="name"       run inputs[name](value, el, event) on every input event
 *
 * Handlers are fn(arg, el, event). There are no inline handlers anywhere, so
 * rendered HTML can be swapped freely without re-wiring anything.
 */
const actions = Object.create(null);
const inputs = Object.create(null);
let closeEnclosingSheet = () => {};
let onEscape = () => false;

export function registerActions(map) {
  for (const [k, fn] of Object.entries(map)) {
    if (actions[k]) throw new Error('Duplicate action: ' + k);
    actions[k] = fn;
  }
}

export function registerInputs(map) {
  for (const [k, fn] of Object.entries(map)) {
    if (inputs[k]) throw new Error('Duplicate input handler: ' + k);
    inputs[k] = fn;
  }
}

/** Run an action by name, as if it had been clicked. */
export function runAction(name, arg, el = null, event = null) {
  const fn = actions[name];
  if (!fn) {
    console.warn('No action registered for', name);
    return undefined;
  }
  return fn(arg, el, event);
}

export function hasAction(name) {
  return !!actions[name];
}

function argOf(el) {
  const raw = el.getAttribute('data-args');
  if (raw != null) {
    try { return JSON.parse(raw); } catch { return undefined; }
  }
  const a = el.getAttribute('data-arg');
  return a == null ? undefined : a;
}

function isDisabled(el) {
  return el.disabled || el.getAttribute('aria-disabled') === 'true';
}

export function initActions({ root = document, closeSheetOf, escape } = {}) {
  if (closeSheetOf) closeEnclosingSheet = closeSheetOf;
  if (escape) onEscape = escape;

  root.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el) || isDisabled(el)) return;
    const name = el.getAttribute('data-action');
    if (el.tagName === 'A') e.preventDefault();
    if (el.hasAttribute('data-dismiss')) closeEnclosingSheet(el);
    runAction(name, argOf(el), el, e);
  });

  root.addEventListener('input', e => {
    const el = e.target.closest('[data-input]');
    if (!el) return;
    const fn = inputs[el.getAttribute('data-input')];
    if (fn) fn(el.value, el, e);
  });

  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (onEscape(e)) e.preventDefault();
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    // Native buttons already click on Enter and Space. Everything else that
    // claims to be a button or switch needs the same, including rows rendered later.
    const el = e.target;
    if (!(el instanceof Element) || el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
    const role = el.getAttribute('role');
    if (role !== 'button' && role !== 'switch' && role !== 'tab') return;
    e.preventDefault();
    el.click();
  });
}
