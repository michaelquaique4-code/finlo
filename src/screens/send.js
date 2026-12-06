/*
 * Send money: pick someone, enter an amount, confirm, done.
 * Step state lives in ui.send. The amount is checked live against the real
 * rules (balance, single transfer cap, what is left of today's limit) by
 * dry-running the same mutation that will do the transfer.
 */
import { $, $$, setText, setHTML, esc } from '../ui/dom.js';
import { navTo, goBack, current } from '../ui/router.js';
import { toast, warn } from '../ui/feedback.js';
import { closeSheet } from '../ui/sheets.js';
import { ui, run, preflight, getState, render as renderAll } from '../app.js';
import { sendMoney } from '../state/mutations.js';
import { contactsByRecency, contactById, dailyLimitLeft, txById } from '../state/selectors.js';
import { money, ghs, relTime, txRef, timeLabel, normalizeGhPhone, firstName, parseAmount } from '../lib/format.js';
import { contactChip, avStyle } from './components.js';
import { isOnline, refreshOffline } from '../ui/connectivity.js';

const TITLES = { 1: 'Send money', 2: 'Enter amount', 3: 'Confirm transfer' };

/** The person being paid, whether a saved contact or a new number. */
function recipient(state) {
  const to = ui.send.to;
  if (!to) return null;
  if (to.contactId) {
    const c = contactById(state, to.contactId);
    return c ? { name: c.name, ini: c.ini, color: c.color, handle: c.handle, contactId: c.id } : null;
  }
  return { name: to.name, ini: '+', color: '#6E8778', handle: to.handle };
}

function input() {
  const to = ui.send.to;
  return {
    ...(to?.contactId ? { contactId: to.contactId } : { recipient: { name: to?.name, handle: to?.handle } }),
    amount: ui.send.amt,
    note: $('note-inp').value
  };
}

function setStep(n) {
  ui.send.step = n;
  renderAll();
}

/** Start the flow afresh. */
export function startSend({ contactId, amount } = {}) {
  ui.send = { step: contactId ? 2 : 1, to: contactId ? { contactId } : null, amt: amount ? String(amount) : '', query: '', result: null };
  $('note-inp').value = '';
  $('contact-search').value = '';
  if (current() !== 'send') navTo('send');
  renderAll();
}

function select(contactId) {
  ui.send.to = { contactId };
  ui.send.amt = '';
  $('note-inp').value = '';
  setStep(2);
}

function sendToNew() {
  const q = $('contact-search').value.trim();
  const phone = normalizeGhPhone(q);
  if (!phone) {
    warn('Type a Ghana mobile number in the search box, like 024 000 0000');
    $('contact-search').focus();
    return;
  }
  ui.send.to = { name: phone, handle: 'MoMo number' };
  ui.send.amt = '';
  setStep(2);
}

function numKey(k) {
  let a = ui.send.amt;
  if (k === '.') {
    if (a.includes('.')) return;
    a = (a || '0') + '.';
  } else if (a === '0') {
    a = k;
  } else {
    if (a.includes('.') && a.split('.')[1].length >= 2) return;
    if (a.replace('.', '').length >= 7) return;
    a += k;
  }
  ui.send.amt = a;
  renderAll();
  const el = $('amt-val');
  el.classList.add('bump');
  setTimeout(() => el.classList.remove('bump'), 140);
}

/** Backspace from a hardware keyboard. */
function numDel() {
  ui.send.amt = ui.send.amt.slice(0, -1);
  renderAll();
}

function displayAmt(a) {
  if (!a || a === '0') return '0';
  const n = parseFloat(a);
  if (Number.isNaN(n)) return '0';
  const dec = a.endsWith('.') ? 0 : a.includes('.') ? a.split('.')[1].length : 0;
  return n.toLocaleString('en-GH', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (a.endsWith('.') ? '.' : '');
}

function goConfirm() {
  const r = preflight(sendMoney, input());
  if (!r.ok) {
    warn(r.error);
    return;
  }
  setStep(3);
}

function execSend() {
  const btn = $('exec-send-btn');
  if (btn.disabled) return;
  const offline = !isOnline();
  const r = run(sendMoney, { ...input(), offline });
  if (!r.ok) {
    warn(r.error);
    setStep(2);
    return;
  }
  ui.send.result = { txId: r.tx.id, offline };
  refreshOffline();
  renderAll();
  $('send-succ').querySelector('.btn-main')?.focus({ preventScroll: true });
}

function finish() {
  const res = ui.send.result;
  ui.send = { step: 1, to: null, amt: '', query: '', result: null };
  navTo('home');
  renderAll();
  toast(res?.offline ? 'Transfer queued. It sends when you reconnect.' : 'Transfer complete');
}

function another() {
  startSend();
}

function back() {
  if (ui.send.result) return finish();
  if (ui.send.step > 1) setStep(ui.send.step - 1);
  else goBack();
}

/** "Send again" from a transaction: same person, same amount, straight to the amount step. */
function sendAgain() {
  const t = txById(getState(), ui.txId);
  closeSheet('tx');
  if (!t?.contactId) return;
  startSend({ contactId: t.contactId, amount: Math.abs(t.amt) });
}

function filterContacts(q) {
  ui.send.query = q;
  renderAll();
}

function clearSearch() {
  $('contact-search').value = '';
  filterContacts('');
  $('contact-search').focus();
}

function hint(state, now) {
  const a = ui.send.amt;
  const n = parseAmount(a);
  const left = dailyLimitLeft(state, now);
  if (!a || !n) return { text: ghs(state.main.balance) + ' available · ' + ghs(left, 0) + ' left of today’s limit', bad: false };
  const r = preflight(sendMoney, input());
  if (!r.ok) return { text: r.error, bad: true };
  return { text: ghs(state.main.balance - n) + ' left after this', bad: false };
}

function avatar(id, r) {
  const el = $(id);
  el.textContent = r.ini;
  el.setAttribute('style', avStyle(r.color, '20'));
}

export function render(state, now) {
  const s = ui.send;
  $$('.send-step').forEach((el, i) => {
    const on = i + 1 === s.step;
    el.classList.toggle('active', on);
    el.inert = !on;
  });
  setText('send-hdr', TITLES[s.step]);
  $('scr-send').dataset.step = s.result ? 'done' : String(s.step);

  // Step 1: contacts
  const all = contactsByRecency(state);
  setHTML('send-chips', all.filter(c => c.fav).slice(0, 5).map(c => contactChip(c, 'select-contact')).join(''));
  const q = s.query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const list = all.filter(c => !q || c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q) || (qDigits.length >= 3 && c.handle.replace(/\D/g, '').includes(qDigits)));
  setHTML('contacts-rows', list.map(c =>
    '<div class="clist-item" data-action="select-contact" data-arg="' + esc(c.id) + '" role="button" tabindex="0">' +
    '<div class="clist-av" style="' + avStyle(c.color, '1f') + '" aria-hidden="true">' + esc(c.ini) + '</div>' +
    '<div class="clist-info"><div class="clist-name">' + esc(c.name) + '</div><div class="clist-sub">' + esc(c.handle) + ' · ' + esc(c.via) + '</div></div>' +
    '<div class="clist-time">' + (c.last ? esc(relTime(c.last, now)) : '') + '</div></div>').join(''));
  $('no-contacts').style.display = list.length ? 'none' : 'block';

  // Step 2 and 3: recipient and amount
  const r = recipient(state);
  if (r) {
    avatar('sel-av', r);
    setText('sel-name', r.name);
    setText('sel-handle', r.handle);
    avatar('conf-av', r);
    setText('conf-name', r.name);
    setText('conf-handle', r.handle);
  }
  setText('amt-val', displayAmt(s.amt));
  $('amt-val').setAttribute('aria-label', 'Amount, GHS ' + displayAmt(s.amt));
  const h = hint(state, now);
  setText('amt-hint', h.text);
  $('amt-hint').classList.toggle('bad', h.bad);

  const n = parseAmount(s.amt) || 0;
  setText('conf-amount', ghs(n));
  setText('conf-total', ghs(n));
  setText('conf-btn-amt', money(n, 2));
  const note = $('note-inp').value.trim();
  setText('conf-note', note || 'None');
  setText('conf-from', 'Finlo Main · •••• ' + state.main.last4);

  // Success
  const succ = $('send-succ');
  const res = s.result;
  succ.classList.toggle('show', !!res);
  succ.inert = !res;
  if (res) {
    const t = state.tx.find(x => x.id === res.txId);
    if (t) {
      setText('suc-title', res.offline ? 'Queued' : 'Sent!');
      setText('suc-amt', ghs(t.amt));
      setText('suc-sub', res.offline ? 'It sends automatically the moment you are back online.' : 'Money is on its way to ' + firstName(r?.name || '') + '.');
      setText('suc-ref', txRef(t));
      setText('suc-time', 'Today, ' + timeLabel(t.ts));
    }
  }
}

export const actions = {
  'go-to-send': () => startSend(),
  'quick-send': id => startSend({ contactId: id }),
  'select-contact': select,
  'send-to-new': sendToNew,
  'clear-contact-search': clearSearch,
  'send-back': back,
  'go-step': n => setStep(Number(n)),
  'num-key': numKey,
  'set-amt': v => { ui.send.amt = String(v); renderAll(); },
  'go-confirm': goConfirm,
  'exec-send': execSend,
  'finish-send': finish,
  'send-another': another,
  'send-again': sendAgain
};

export const inputs = {
  'filter-contacts': filterContacts
};

export function init() {
  // A hardware keyboard works on the amount step.
  document.addEventListener('keydown', e => {
    if (current() !== 'send' || ui.send.step !== 2 || ui.send.result || e.target.closest('input,textarea') || document.querySelector('.bsh.live')) return;
    if (/^[\d.]$/.test(e.key)) { e.preventDefault(); numKey(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); numDel(); }
    else if (e.key === 'Enter' && !e.target.closest('button,[role=button]')) { e.preventDefault(); goConfirm(); }
  });
  $('note-inp').addEventListener('input', () => setText('conf-note', $('note-inp').value.trim() || 'None'));
  // Enter in the search box picks the single match, or a typed number.
  $('contact-search').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const rows = document.querySelectorAll('#contacts-rows .clist-item');
    if (rows.length === 1) rows[0].click();
    else if (!rows.length) sendToNew();
  });
}

