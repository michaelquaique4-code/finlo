/* Transaction history, transaction detail, add money, statement export. */
import { $, $$, setText, setHTML, esc, copyText } from '../ui/dom.js';
import { go } from '../ui/router.js';
import { toast, warn } from '../ui/feedback.js';
import { openSheet, closeSheet, registerSheet, isOpen } from '../ui/sheets.js';
import { ui, run, getState, now as clockNow, render as renderAll } from '../app.js';
import { addMoney } from '../state/mutations.js';
import { filterTx, txById, FILTERS } from '../state/selectors.js';
import { ghs, signed, groupLabel, timeLabel, dateLabel, txRef, money } from '../lib/format.js';
import { txList } from './components.js';

const PAGE = 30;

export function render(state, now) {
  $$('#scr-txhistory .filter-chip').forEach(c => {
    const on = c.getAttribute('data-arg') === ui.filter;
    c.classList.toggle('on', on);
    c.setAttribute('aria-pressed', String(on));
  });
  const list = filterTx(state, ui.filter);
  const shown = list.slice(0, ui.historyLimit);
  setHTML('tx-rows', txList(shown, now));
  $('tx-empty').style.display = list.length ? 'none' : 'block';
  $('tx-more-wrap').hidden = list.length <= shown.length;
  setText('tx-more', 'Show older transactions (' + (list.length - shown.length) + ' more)');
  setText('f-acct-no', state.main.accountNo);
  if (isOpen('tx')) renderTxSheet(state, now);
}

/* ---------- transaction detail ---------- */

function renderTxSheet(state, now) {
  const t = txById(state, ui.txId);
  if (!t) return false;
  const pos = t.amt > 0;
  setText('tx-d-ico', t.ico);
  $('tx-d-ico').style.background = t.bg;
  setText('tx-d-name', t.name);
  setText('tx-d-amt', signed(t.amt));
  $('tx-d-amt').style.color = pos ? 'var(--grn)' : 'var(--ink)';
  const [cls, label] = t.pending ? ['gld', '⏳ Queued, sends when you reconnect'] : pos ? ['grn', '✓ Received'] : ['gld', '✓ Completed'];
  setHTML('tx-d-pill', '<span class="pill ' + cls + '">' + esc(label) + '</span>');
  setText('tx-d-cat', t.cat + (t.account ? ' · ' + t.account : ''));
  setText('tx-d-dt', groupLabel(t.ts, now) + ' · ' + timeLabel(t.ts));
  const note = t.note || (t.token ? 'Token ' + t.token : '');
  $('tx-d-note-row').hidden = !note;
  setText('tx-d-note', note);
  setText('tx-d-ref', txRef(t));
  const again = $('tx-d-again');
  if (t.contactId && t.type === 'sent') {
    again.hidden = false;
    again.textContent = 'Send ' + ghs(t.amt) + ' again';
    again.setAttribute('data-action', 'send-again');
    again.removeAttribute('data-arg');
  } else if (t.billerId && t.type === 'bill') {
    again.hidden = false;
    again.textContent = 'Pay this bill again';
    again.setAttribute('data-action', 'pay-again');
    again.setAttribute('data-arg', t.billerId);
  } else {
    again.hidden = true;
  }
  return true;
}

/* ---------- add money ---------- */

function add(method) {
  const r = run(addMoney, { method, amount: $('add-amt').value });
  if (!r.ok) {
    $('add-amt').setAttribute('aria-invalid', 'true');
    warn(r.error);
    $('add-amt').focus();
    return;
  }
  closeSheet('addmoney');
  toast(ghs(r.tx.amt) + ' added from ' + r.method.name, '💸');
}

/* ---------- export ---------- */

const csvCell = v => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** CSV of the current filter, newest first. Amounts are signed, in GHS. */
export function statementCsv(list) {
  const head = ['Date', 'Time', 'Description', 'Category', 'Amount (GHS)', 'Status', 'Reference'];
  const rows = list.map(t => [new Date(t.ts).toISOString().slice(0, 10), timeLabel(t.ts), t.name, t.cat, (t.amt > 0 ? '' : '-') + money(Math.abs(t.amt), 2).replace(/,/g, ''), t.pending ? 'Queued' : 'Completed', txRef(t)]);
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

function exportStatement() {
  const list = filterTx(getState(), ui.filter);
  if (!list.length) { warn('Nothing to export in this filter'); return; }
  const blob = new Blob([statementCsv(list)], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'finlo-statement-' + new Date(clockNow()).toISOString().slice(0, 10) + '.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Statement downloaded · ' + list.length + ' transactions', '📄');
}

async function copyRef() {
  const t = txById(getState(), ui.txId);
  if (!t) return;
  const ok = await copyText(txRef(t));
  toast(ok ? 'Reference copied' : 'Reference: ' + txRef(t), ok ? '🔗' : 'ℹ️');
}

async function copyAccount() {
  const no = getState().main.accountNo;
  const ok = await copyText(no);
  toast(ok ? 'Account number copied' : 'Your account number is ' + no, ok ? '📋' : 'ℹ️');
}

function downloadReceipt() {
  const t = txById(getState(), ui.txId);
  if (!t) return;
  const text = ['Finlo receipt', '', t.name, signed(t.amt), t.cat, dateLabel(t.ts) + ' ' + timeLabel(t.ts), 'Reference ' + txRef(t), 'Fee: Free', t.pending ? 'Status: Queued' : 'Status: Completed'].join('\n');
  const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'finlo-receipt-' + txRef(t) + '.txt';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Receipt downloaded', '📄');
}

export const actions = {
  'set-filter': f => { ui.filter = f in FILTERS ? f : 'all'; ui.historyLimit = PAGE; renderAll(); },
  'clear-tx-filter': () => { ui.filter = 'all'; renderAll(); },
  'history-more': () => { ui.historyLimit += PAGE; renderAll(); },
  'export-statement': exportStatement,
  'open-tx': id => openSheet('tx', id),
  'copy-tx-ref': copyRef,
  'tx-receipt': downloadReceipt,
  'pay-again': id => { closeSheet('tx'); go('bills'); setTimeout(() => openSheet('bill', id), 200); },
  'add-money': add,
  'copy-account': copyAccount
};

export function init() {
  registerSheet('tx', {
    onOpen(id) {
      ui.txId = id;
      return renderTxSheet(getState(), clockNow());
    }
  });
  registerSheet('addmoney', {
    onOpen() { $('add-amt').value = ''; $('add-amt').removeAttribute('aria-invalid'); }
  });
}
