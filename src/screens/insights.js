/* Insights: where the money went, against budget and against the previous period. */
import { $, $$, setText, setHTML, esc } from '../ui/dom.js';
import { toast, warn } from '../ui/feedback.js';
import { openSheet, closeSheet, registerSheet, isOpen } from '../ui/sheets.js';
import { ui, run, getState, now as clockNow, render as renderAll } from '../app.js';
import { setBudget } from '../state/mutations.js';
import { WINDOWS, spendIn, prevSpendIn, budgetUsage, byCategory, donutArcs, weekBars, topMerchant, txInCategory } from '../state/selectors.js';
import { ghs, money, groupLabel } from '../lib/format.js';
import { txRow, emptyState } from './components.js';
import { growFill } from './home.js';

const SPAN = { week: '7 days', month: '30 days', year: '12 months' };
const R = 52;

const windowMs = () => WINDOWS[ui.period] || WINDOWS.month;

function renderDonut(rows, total) {
  let html = '<circle r="' + R + '" fill="none" stroke="rgba(245,240,232,.06)" stroke-width="22"/>';
  const top = rows.slice(0, 5);
  // Anything past the top five is drawn as one "Other" arc so the ring always closes.
  if (rows.length > 5) {
    const rest = rows.slice(5).reduce((a, r) => a + r.pct, 0);
    top.push({ name: 'Other', color: '#6E8778', pct: rest });
  }
  for (const a of donutArcs(top, R)) {
    html += '<circle r="' + R + '" fill="none" stroke="' + esc(a.color) + '" stroke-width="22" stroke-dasharray="' + a.len.toFixed(2) + ' ' + a.gap.toFixed(2) + '" stroke-dashoffset="' + a.offset.toFixed(2) + '" transform="rotate(-90)"/>';
  }
  setHTML('donut-g', html);
  setText('donut-total', ghs(total, 0));
  setText('donut-title', total
    ? 'Spending by category, last ' + SPAN[ui.period] + ': ' + top.map(r => r.name + ' ' + Math.round(r.pct) + '%').join(', ')
    : 'No spending in the last ' + SPAN[ui.period]);
  setHTML('donut-legend', rows.length
    ? top.map(r => '<div class="leg-item"' + (r.name === 'Other' && rows.length > 5 ? '' : ' data-action="open-cat" data-arg="' + esc(r.name) + '" role="button" tabindex="0"') + '>' +
      '<div class="leg-dot" style="background:' + esc(r.color) + '"></div><span class="leg-name">' + esc(r.name) + '</span><span class="leg-pct">' + Math.round(r.pct) + '%</span></div>').join('')
    : '<div class="leg-empty">No spending in the last ' + SPAN[ui.period] + '.</div>');
}

function renderBars(state, now) {
  setHTML('week-bars', weekBars(state, now).map(d =>
    '<div class="w-col" role="listitem" aria-label="' + esc(d.long + (d.today ? ' (today)' : '') + ': ' + ghs(d.value, 0)) + '">' +
    '<div class="w-track"><div class="w-bar' + (d.today ? ' hi' : '') + '" style="height:' + d.h.toFixed(1) + '%"></div></div>' +
    '<div class="w-day' + (d.today ? ' hi' : '') + '" aria-hidden="true">' + esc(d.label) + '</div></div>').join(''));
}

function renderCats(rows) {
  if (!rows.length) {
    setHTML('cat-list', emptyState('📊', 'Nothing spent yet', 'Once you spend or send money in this period, your categories appear here.'));
    return;
  }
  const top = rows[0].amt || 1;
  setHTML('cat-list', rows.map(r =>
    '<div class="cat-row" data-action="open-cat" data-arg="' + esc(r.name) + '" role="button" tabindex="0">' +
    '<div class="cat-ico" style="background:' + esc(r.color) + '1a" aria-hidden="true">' + r.ico + '</div>' +
    '<div class="cat-body"><div class="cat-name">' + esc(r.name) + '</div><div class="cat-count">' + r.count + ' transaction' + (r.count === 1 ? '' : 's') + '</div></div>' +
    '<div class="cat-right"><div class="cat-amt">' + ghs(r.amt, 0) + '</div>' +
    '<div class="cat-mini-bar" aria-hidden="true"><div class="cat-mini-fill" style="width:' + ((r.amt / top) * 100).toFixed(0) + '%;background:' + esc(r.color) + '"></div></div></div></div>').join(''));
}

function renderCompare(state, now) {
  const ms = windowMs();
  const sp = spendIn(state, ms, now), prev = prevSpendIn(state, ms, now);
  setText('f-mc-title', 'vs. previous ' + SPAN[ui.period]);
  setText('f-mc-this-lbl', 'Last ' + SPAN[ui.period]);
  setText('f-mc-prev-lbl', 'Previous ' + SPAN[ui.period]);
  setText('f-mc-this', ghs(sp, 0));
  setText('f-mc-prev', ghs(prev, 0));
  const max = Math.max(sp, prev);
  $('f-mc-bar').style.width = (max ? (sp / max) * 100 : 0) + '%';
  const pill = $('f-mc-pill');
  if (!prev) {
    pill.hidden = true;
    setText('f-mc-note', sp ? 'Nothing spent in the previous ' + SPAN[ui.period] + ' to compare with.' : 'No spending in either period.');
    return;
  }
  const diff = sp - prev, lower = diff <= 0, pc = Math.round((Math.abs(diff) / prev) * 100);
  pill.hidden = false;
  pill.className = 'pill ' + (lower ? 'grn' : 'red');
  pill.textContent = pc === 0 ? 'About the same' : (lower ? '▼ ' : '▲ ') + pc + '% ' + (lower ? 'lower' : 'higher');
  setText('f-mc-note', pc === 0 ? '' : ghs(diff, 0) + (lower ? ' less' : ' more') + ' than before');
}

function renderTopMerchant(state, now) {
  const m = topMerchant(state, windowMs(), now);
  setHTML('top-merchant', m
    ? '<div class="merchant-card"><div class="merchant-ico" style="background:' + esc(m.bg) + '" aria-hidden="true">' + esc(m.ico) + '</div>' +
      '<div style="flex:1"><div class="merchant-name">' + esc(m.name) + '</div><div class="merchant-meta">' + m.visits + ' visit' + (m.visits === 1 ? '' : 's') + ' · ' + ghs(m.total, 0) + ' total</div></div></div>'
    : emptyState('🛒', 'No card payments', 'Pay with your Finlo card and your most visited shop shows up here.'));
}

function renderBudget(state, now) {
  const b = budgetUsage(state, now);
  setText('f-budget-line', ghs(b.spent, 0) + ' / ' + money(b.budget, 0));
  $('budget-fill').style.width = b.pct + '%';
  $('budget-fill').classList.toggle('over', b.rawPct >= 100);
  if (isOpen('budget')) budgetPreview(ui.budgetDraft ?? b.budget);
}

export function render(state, now) {
  $$('.period-pill').forEach(p => {
    const on = p.getAttribute('data-arg') === ui.period;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
  const { rows, total } = byCategory(state, windowMs(), now);
  renderDonut(rows, total);
  renderBars(state, now);
  renderCats(rows);
  renderCompare(state, now);
  renderTopMerchant(state, now);
  renderBudget(state, now);
  if (isOpen('cat') && ui.cat) renderCatSheet(state, now, false);
}

export function onEnter(state, now) {
  growFill($('budget-fill'), budgetUsage(state, now).pct);
}

/* ---------- category sheet ---------- */

function renderCatSheet(state, now, fromZero) {
  const { rows } = byCategory(state, windowMs(), now);
  const r = rows.find(x => x.name === ui.cat);
  if (!r) return false;
  setText('cat-d-title', r.name);
  setText('cat-d-ico', r.ico);
  $('cat-d-ico').style.background = r.color + '1a';
  setText('cat-d-amt', ghs(r.amt, 0));
  setText('cat-d-count', r.count + ' transaction' + (r.count === 1 ? '' : 's') + ' in the last ' + SPAN[ui.period]);
  setText('cat-d-share', Math.round(r.pct) + '% of your spending in the last ' + SPAN[ui.period]);
  const bar = $('cat-d-bar');
  bar.style.background = r.color;
  if (fromZero) {
    bar.style.width = '0%';
    setTimeout(() => { bar.style.width = r.pct + '%'; }, 120);
  } else bar.style.width = r.pct + '%';
  setHTML('cat-tx-list', '<div class="list-card">' + txInCategory(state, r.name, windowMs(), now).map(t => txRow(t, { meta: esc(groupLabel(t.ts, now)), status: false })).join('') + '</div>');
  return true;
}

/* ---------- budget sheet ---------- */

function budgetPreview(v) {
  const n = Math.round(Number(v));
  ui.budgetDraft = n;
  const b = budgetUsage(getState(), clockNow());
  setText('budget-val', money(n, 0));
  $('budget-slider').value = n;
  $('budget-slider').setAttribute('aria-valuetext', 'GHS ' + money(n, 0));
  const pct = n ? Math.round((b.spent / n) * 100) : 0;
  setText('budget-hint', 'You have used ' + ghs(b.spent, 0) + ' (' + pct + '%) of this in the last 30 days');
}

function saveBudget() {
  const r = run(setBudget, { amount: ui.budgetDraft });
  if (!r.ok) { warn(r.error); return; }
  closeSheet('budget');
  toast('Budget set to ' + ghs(r.budget, 0));
}

export const actions = {
  'set-period': p => { ui.period = WINDOWS[p] ? p : 'month'; renderAll(); },
  'open-cat': name => openSheet('cat', name),
  'set-budget': v => budgetPreview(v),
  'save-budget': saveBudget
};

export const inputs = {
  'update-budget': budgetPreview
};

export function init() {
  registerSheet('cat', {
    onOpen(name) {
      if (name) ui.cat = name;
      return renderCatSheet(getState(), clockNow(), true);
    },
    onClose() { $('cat-d-bar').style.width = '0%'; }
  });
  registerSheet('budget', {
    onOpen() { budgetPreview(getState().budget); },
    onClose() { ui.budgetDraft = null; }
  });
}
