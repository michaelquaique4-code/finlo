/* Request money from one person, or split a bill between several. */
import { $, setText, setHTML, esc } from '../ui/dom.js';
import { toast, warn } from '../ui/feedback.js';
import { closeSheet, registerSheet } from '../ui/sheets.js';
import { ui, run, getState, render as renderAll } from '../app.js';
import { requestMoney, splitBill, splitEvenly } from '../state/mutations.js';
import { contactsByRecency, contactById } from '../state/selectors.js';
import { ghs, firstName, parseAmount, round2 } from '../lib/format.js';
import { contactChip, avStyle } from './components.js';

export function render(state) {
  setHTML('req-chips', contactsByRecency(state).filter(c => c.fav).map(c => contactChip(c, 'sel-req', 'req-chip', 'req-av', 'req-nm')).join(''));
  const c = ui.reqContactId ? contactById(state, ui.reqContactId) : null;
  $('req-empty').style.display = c ? 'none' : 'flex';
  $('req-form').style.display = c ? 'flex' : 'none';
  for (const chip of document.querySelectorAll('#req-chips .req-chip')) chip.setAttribute('aria-pressed', String(chip.getAttribute('data-arg') === ui.reqContactId));
  if (c) {
    const av = $('req-sel-av');
    av.textContent = c.ini;
    av.setAttribute('style', av.getAttribute('style').replace(/background:[^;]+;color:[^;]+/, avStyle(c.color, '1f')));
    setText('req-sel-name', c.name);
    setText('req-sel-sub', c.handle);
  }
}

function select(id) {
  ui.reqContactId = id;
  $('req-amt').value = '';
  $('req-note').value = '';
  renderAll();
  $('req-amt').focus({ preventScroll: true });
}

function send() {
  const r = run(requestMoney, { contactId: ui.reqContactId, amount: $('req-amt').value, note: $('req-note').value });
  if (!r.ok) {
    $('req-amt').setAttribute('aria-invalid', 'true');
    warn(r.error);
    $('req-amt').focus();
    return;
  }
  $('req-amt').removeAttribute('aria-invalid');
  toast('Request for ' + ghs(r.request.amount) + ' sent to ' + firstName(r.contact.name));
  ui.reqContactId = null;
  renderAll();
}

/* ---------- split ---------- */

let members = [];

function renderSplit() {
  const s = getState();
  members = contactsByRecency(s).filter(c => c.fav).slice(0, 3);
  setHTML('split-members',
    '<div class="split-mem"><div class="split-av" style="background:rgba(36,77,60,.1);color:var(--fm)" aria-hidden="true">' + esc(s.user.initials) + '</div>' +
    '<span class="split-who">You</span><output class="split-inp split-you" id="split-you" aria-label="Your share">0.00</output></div>' +
    members.map((c, i) => '<div class="split-mem"><div class="split-av" style="' + avStyle(c.color, '1f') + '" aria-hidden="true">' + esc(c.ini) + '</div>' +
      '<label class="split-who" for="sp' + (i + 1) + '">' + esc(firstName(c.name)) + '</label>' +
      '<input class="split-inp" id="sp' + (i + 1) + '" type="text" inputmode="decimal" placeholder="0" autocomplete="off" data-input="split-hint" aria-label="' + esc(firstName(c.name)) + '’s share in GHS"></div>').join(''));
  setText('split-even-btn', 'Split equally between ' + (members.length + 1));
  splitHint();
}

const shareInputs = () => members.map((_, i) => $('sp' + (i + 1)));

function splitHint() {
  const total = parseAmount($('split-total').value);
  const theirs = round2(shareInputs().reduce((a, el) => a + (parseAmount(el.value) || 0), 0));
  const hint = $('split-hint');
  if (!total) {
    setText('split-you', '0.00');
    hint.textContent = 'Enter the total, then split it equally or type each share.';
    hint.classList.remove('bad');
    return;
  }
  const yours = round2(total - theirs);
  setText('split-you', yours.toFixed(2));
  hint.textContent = yours < 0 ? 'The shares come to ' + ghs(theirs) + ', more than the total.' : 'Your share: ' + ghs(yours) + '. You will request ' + ghs(theirs) + ' in total.';
  hint.classList.toggle('bad', yours < 0);
}

function splitEven() {
  const total = parseAmount($('split-total').value);
  if (!total) {
    warn('Enter the total to split first');
    $('split-total').focus();
    return;
  }
  const shares = splitEvenly(total, members.length + 1);
  shareInputs().forEach((el, i) => { el.value = shares[i + 1].toFixed(2); });
  splitHint();
}

function sendSplit() {
  const r = run(splitBill, { total: $('split-total').value, shares: members.map((c, i) => ({ contactId: c.id, amount: $('sp' + (i + 1)).value })) });
  if (!r.ok) {
    warn(r.error);
    if (r.field === 'total') $('split-total').focus();
    return;
  }
  closeSheet('split');
  toast('Requests sent to ' + r.requests.length + (r.requests.length === 1 ? ' person' : ' people') + '. Your share is ' + ghs(r.yourShare) + '.');
}

export const actions = {
  'sel-req': select,
  'clear-req': () => { ui.reqContactId = null; renderAll(); },
  'set-req-amt': v => { $('req-amt').value = v; $('req-amt').removeAttribute('aria-invalid'); },
  'send-request': send,
  'split-even': splitEven,
  'send-split': sendSplit
};

export const inputs = {
  'split-calc': splitHint,
  'split-hint': splitHint
};

export function init() {
  registerSheet('split', {
    onOpen() { $('split-total').value = ''; renderSplit(); }
  });
  $('req-amt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
}
