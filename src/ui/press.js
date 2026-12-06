/*
 * Press feedback on pointer-down, not on click: the element answers the
 * finger immediately. Dragging more than 10px away cancels it, so a scroll
 * that starts on a row never looks like a tap.
 */
export const PRESS = [
  '.txr', '.clist-item', '.si', '.notif-item', '.cat-row', '.add-opt', '.cur-opt', '.goal-card', '.cur-card',
  '.bill-item', '.lock-card', '.fcard', '.card-act', '.sh-act', '.qa', '.qs-contact', '.contact-chip', '.req-chip',
  '.btn-main', '.btn-sec', '.btn-danger', '.empty-btn', '.nk', '.pk', '.q-amt', '.bk', '.sh-x', '.icobtn', '.lock-cta',
  '.undo-btn', '.add-goal-btn', '.emoji-btn', '.freq-btn', '.filter-chip', '.period-pill', '.save-tab', '.atab',
  '.btn-gold-full', '.btn-pdk', '.btn-odk', '.btn-ghost-dk', '.qr-teaser', '.spend-strip', '.err-btn', '.more-btn', '.leg-item'
].join(',');

export function initPress(root = document) {
  let pressed = null, start = null;
  const release = () => {
    pressed?.classList.remove('pressed');
    pressed = null;
  };
  root.addEventListener('pointerdown', e => {
    const t = e.target.closest(PRESS);
    if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
    pressed = t;
    start = [e.clientX, e.clientY];
    t.classList.add('pressable', 'pressed');
  }, true);
  root.addEventListener('pointermove', e => {
    if (pressed && (Math.abs(e.clientX - start[0]) > 10 || Math.abs(e.clientY - start[1]) > 10)) release();
  }, true);
  for (const ev of ['pointerup', 'pointercancel']) root.addEventListener(ev, release, true);
  // Elements present at boot get the class up front so their first press animates.
  for (const el of root.querySelectorAll(PRESS)) el.classList.add('pressable');
}
