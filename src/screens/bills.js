/* Pay bills: pick a biller, enter the account and amount, pay from the wallet. */
import { $, setText, setHTML, esc } from '../ui/dom.js';
import { toast, warn } from '../ui/feedback.js';
import { openSheet, closeSheet, registerSheet } from '../ui/sheets.js';
import { ui, run, getState } from '../app.js';
import { payBill } from '../state/mutations.js';
import { recentBills } from '../state/selectors.js';
import { BILLERS, biller } from '../data/catalog.js';
import { ghs, groupLabel, timeLabel } from '../lib/format.js';
import { txRow, emptyState } from './components.js';

export function render(state, now) {
  setHTML('bills-grid', BILLERS.map(b =>
    '<div class="bill-item" data-action="open-bill" data-arg="' + b.id + '" role="button" tabindex="0" aria-label="Pay ' + esc(b.name) + ', ' + esc(b.type) + '">' +
    '<div class="bill-ico" aria-hidden="true">' + b.ico + '</div><div class="bill-name">' + esc(b.short) + '</div></div>').join(''));
  const recent = recentBills(state, 4);
  setHTML('bills-recent', recent.length
    ? recent.map(t => txRow(t, { meta: esc(groupLabel(t.ts, now) + ' · ' + timeLabel(t.ts) + (t.token ? ' · Token sent' : '')) })).join('')
    : emptyState('🧾', 'No bills paid yet', 'Bills you pay from Finlo show up here with their receipts.'));
  $('bills-recent').classList.toggle('is-empty', !recent.length);
  setText('f-payfrom', 'Finlo Main · ' + ghs(state.main.balance));
}

function open(id) {
  return openSheet('bill', id);
}

function pay() {
  const b = biller(ui.billId);
  const acct = $('bill-acct'), amt = $('bill-amt');
  acct.removeAttribute('aria-invalid');
  amt.removeAttribute('aria-invalid');
  const r = run(payBill, { billerId: ui.billId, account: acct.value, amount: amt.value });
  if (!r.ok) {
    const field = r.field === 'account' ? acct : r.field === 'amount' ? amt : null;
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
    warn(r.error);
    return;
  }
  closeSheet('bill');
  toast(b.name + ' paid · ' + ghs(r.tx.amt) + (r.token ? '. Token ' + r.token : ''), b.ico);
}

export const actions = {
  'open-bill': open,
  'bill-amount': v => { $('bill-amt').value = v; $('bill-amt').removeAttribute('aria-invalid'); },
  'pay-bill': pay
};

export function init() {
  registerSheet('bill', {
    onOpen(id) {
      const b = biller(id);
      if (!b) return false;
      ui.billId = id;
      setText('bill-ico', b.ico);
      $('bill-ico').style.background = b.bg;
      setText('bill-name', b.name);
      setText('bill-type', b.type);
      setText('bill-acct-lbl', b.acctLabel);
      const acct = $('bill-acct');
      acct.value = '';
      acct.inputMode = b.acctLabel === 'Phone number' ? 'tel' : b.id === 'school' || b.id === 'insurance' ? 'text' : 'numeric';
      acct.placeholder = b.acctLabel === 'Phone number' ? 'e.g. 024 000 0000' : 'e.g. 0123456789';
      $('bill-amt').value = '';
      for (const el of [acct, $('bill-amt')]) el.removeAttribute('aria-invalid');
      setText('f-payfrom', 'Finlo Main · ' + ghs(getState().main.balance));
    }
  });
  $('bill-amt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pay(); } });
}
