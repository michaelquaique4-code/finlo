/* Card: freeze, details, daily limit, report lost. */
import { $, setText, setHTML } from '../ui/dom.js';
import { toast, warn, dangerConfirm } from '../ui/feedback.js';
import { registerSheet } from '../ui/sheets.js';
import { run, getState } from '../app.js';
import { setCardFrozen, blockCard } from '../state/mutations.js';
import { cardTx, todayOut } from '../state/selectors.js';
import { ghs, money, groupLabel, timeLabel } from '../lib/format.js';
import { txRow, emptyState } from './components.js';

let cvvTimer = 0;

export function render(state, now) {
  const c = state.card;
  setText('card-num', '•••• •••• •••• ' + c.last4);
  setText('card-holder', state.user.name);
  setText('card-exp', 'Exp ' + c.exp);
  const vis = $('card-visual');
  vis.classList.toggle('frozen', c.frozen);
  vis.setAttribute('aria-label', 'Finlo Visa debit card ending ' + c.last4 + (c.blocked ? ', blocked' : c.frozen ? ', frozen' : ''));

  const [whole, dec] = money(state.main.balance, 2).split('.');
  setText('f-cardbal', 'GHS ' + whole);
  setText('f-cardbal-dec', '.' + dec);

  const status = $('card-status');
  status.textContent = c.blocked ? '🚫 Blocked. Your replacement arrives in 3 to 5 working days.' : c.frozen ? '❄️ Frozen. Card payments are paused until you unfreeze it.' : '';
  status.hidden = !status.textContent;
  status.classList.toggle('bad', c.blocked);

  const fz = $('freeze-act');
  fz.setAttribute('aria-pressed', String(c.frozen));
  fz.setAttribute('aria-disabled', String(c.blocked));
  setText('freeze-ico', c.frozen ? '🔓' : '🔒');
  setText('freeze-lbl', c.frozen ? 'Unfreeze' : 'Freeze card');
  $('report-act').setAttribute('aria-disabled', String(c.blocked));

  const used = todayOut(state, now), lim = state.main.dailyLimit;
  const pct = Math.min(100, lim ? (used / lim) * 100 : 0);
  setText('f-limit-line', ghs(used, 0) + ' / ' + money(lim, 0));
  setText('f-limit-pct', Math.round(pct) + '%');
  $('f-limit-bar').style.width = pct + '%';

  const list = cardTx(state, 4);
  setHTML('card-tx', list.length
    ? list.map(t => txRow(t, { meta: groupLabel(t.ts, now) + ' · ' + timeLabel(t.ts) })).join('')
    : emptyState('💳', 'No card payments yet', 'Shop with your Finlo card and purchases appear here.'));

  setText('cd-num', '•••• •••• •••• ' + c.last4);
  setText('cd-exp', c.exp.replace('/', ' / '));
  setText('cd-name', state.user.name.toUpperCase());
}

function freeze() {
  const c = getState().card;
  const r = run(setCardFrozen, { frozen: !c.frozen });
  if (!r.ok) { warn(r.error); return; }
  toast(r.frozen ? 'Card frozen. No new card payments.' : 'Card unfrozen', r.frozen ? '❄️' : '✓');
}

function reportLost() {
  const c = getState().card;
  if (c.blocked) { warn('This card is already blocked. Your replacement is on its way.'); return; }
  dangerConfirm({
    icon: '🚫', title: 'Report this card lost?',
    body: 'Card ending ' + c.last4 + ' will be blocked immediately and cannot be reactivated. Your balance and scheduled payments are unaffected. A replacement arrives in 3 to 5 working days.',
    confirmLabel: 'Block card and order replacement',
    onConfirm() {
      const r = run(blockCard);
      toast(r.ok ? 'Card blocked. Replacement ordered.' : r.error, r.ok ? '🚫' : '⚠️');
    }
  });
}

function hideCvv() {
  clearTimeout(cvvTimer);
  setText('cvv-val', '•••');
  setText('cvv-btn', 'Reveal CVV for 30 seconds');
}

function revealCvv() {
  if (getState().card.blocked) { warn('This card is blocked, so its details are hidden.'); return; }
  // Prototype: the CVV would come from the card issuer, never from app state.
  setText('cvv-val', '418');
  setText('cvv-btn', 'Hiding in 30 seconds');
  clearTimeout(cvvTimer);
  cvvTimer = setTimeout(hideCvv, 30000);
}

export const actions = {
  'freeze-card': freeze,
  'report-card-lost': reportLost,
  'reveal-cvv': revealCvv
};

export function init() {
  registerSheet('carddet', { onClose: hideCvv });
}
