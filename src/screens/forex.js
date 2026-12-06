/*
 * Forex converter. Rates are units of a currency per 1 GHS, so any pair
 * converts through GHS: amount / rate(from) * rate(to). Rates come from
 * data/rates.js: live when they could be fetched, bundled samples otherwise,
 * and the screen says which.
 */
import { $, setText, setHTML, esc } from '../ui/dom.js';
import { openSheet, closeSheet, registerSheet } from '../ui/sheets.js';
import { onEnter } from '../ui/router.js';
import { ui, render as renderAll } from '../app.js';
import { CURRENCIES, FX_FEATURED, currency } from '../data/catalog.js';
import { rateOf, changeOf, ratesInfo, refreshRates, initRates } from '../data/rates.js';
import { parseAmount, relTime } from '../lib/format.js';

export function convert(amount, fromCode, toCode) {
  if (!currency(fromCode) || !currency(toCode)) return NaN;
  return (amount / rateOf(fromCode)) * rateOf(toCode);
}

/** "▲ +0.12%" / "▼ 0.05%", or null when there is no previous day to compare with. */
function changeText(code) {
  const c = changeOf(code);
  if (c == null) return null;
  return { text: (c > 0 ? '▲ +' : c < 0 ? '▼ ' : '') + c.toFixed(2) + '%', dn: c < 0 };
}

/** Where the numbers come from, said plainly. */
export function sourceNote(info, now) {
  if (!info.live) return 'Sample rate. Live rates load when you are online.';
  return 'Updated ' + relTime(info.updated, now).replace(/^(Today|Yesterday|Just now)/, m => m.toLowerCase());
}

const fmt = (n, dp = 2) => n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** "0.0835", "126.40": enough digits to be useful for small and large rates. */
const rateText = r => (r >= 10 ? fmt(r, 2) : String(+r.toPrecision(3)));

export function render(_state, now) {
  const { from: fc, to: tc, amount } = ui.fx;
  const from = currency(fc), to = currency(tc);
  setText('fx-from-flag', from.flag);
  setText('fx-from-code', from.code);
  setText('fx-from-name', from.name);
  setText('fx-flag', to.flag);
  setText('fx-code', to.code);
  setText('fx-name', to.name);
  $('fx-from-sel').setAttribute('aria-label', 'You send ' + from.name + '. Change currency');
  $('fx-to-sel').setAttribute('aria-label', 'Recipient gets ' + to.name + '. Change currency');
  $('fx-inp').setAttribute('aria-label', 'Amount in ' + from.name);
  const n = parseAmount(amount);
  const res = $('fx-result');
  if (amount.trim() === '' || Number.isNaN(n)) {
    res.textContent = amount.trim() === '' ? to.sym.trim() + '0.00' : 'Enter an amount';
    res.classList.toggle('bad', amount.trim() !== '');
  } else {
    res.textContent = to.sym + fmt(convert(n, fc, tc));
    res.classList.remove('bad');
  }
  setText('fx-rate-note', '1 ' + from.code + ' = ' + rateText(convert(1, fc, tc)) + ' ' + to.code + ' · ' + sourceNote(ratesInfo(), now));
  // The badge follows the foreign side: how its price in cedis moved since the last published day.
  const moving = to.code !== 'GHS' ? to : from;
  const ch = changeText(moving.code);
  const badge = $('fx-badge');
  badge.hidden = !ch;
  if (ch) {
    badge.textContent = ch.text + ' ' + moving.code + ' since yesterday';
    badge.classList.toggle('dn', ch.dn);
  }

  setHTML('cur-grid', FX_FEATURED.map(currency).map(c =>
    '<div class="cur-card' + (fc === 'GHS' && tc === c.code ? ' on' : '') + '" data-action="fx-set-to" data-arg="' + c.code + '" role="button" tabindex="0" aria-label="Convert cedis to ' + esc(c.name) + '">' +
    '<div class="cc-flag" aria-hidden="true">' + c.flag + '</div><div class="cc-code">' + c.code + '</div><div class="cc-name">' + esc(c.name) + '</div>' +
    '<div class="cc-rate">1 GHS = ' + rateText(rateOf(c.code)) + '</div>' + cardChange(c.code) + '</div>').join(''));
}

function cardChange(code) {
  const ch = changeText(code);
  return ch ? '<div class="cc-chg ' + (ch.dn ? 'dn' : 'up') + '">' + ch.text + ' since yesterday</div>' : '';
}

function renderPicker() {
  const other = ui.fx.picking === 'from' ? ui.fx.to : ui.fx.from;
  const sel = ui.fx[ui.fx.picking];
  setHTML('fxcur-list', CURRENCIES.filter(c => c.code !== other).map(c =>
    '<div class="cur-opt" data-action="fx-choose" data-arg="' + c.code + '" role="button" tabindex="0" aria-current="' + (c.code === sel) + '">' +
    '<span style="font-size:24px" aria-hidden="true">' + c.flag + '</span><div style="flex:1"><div style="font-size:14px;font-weight:600;color:var(--ink)">' + esc(c.name) + '</div>' +
    '<div style="font-size:11px;color:var(--ink3)">' + c.code + (c.code === 'GHS' ? '' : ' · 1 GHS = ' + rateText(rateOf(c.code))) + '</div></div>' +
    '<span style="color:var(--ink3)" aria-hidden="true">' + (c.code === sel ? '✓' : '›') + '</span></div>').join(''));
}

function choose(code) {
  ui.fx[ui.fx.picking] = code;
  closeSheet('fxcur');
  renderAll();
}

export const actions = {
  'fx-pick': side => { ui.fx.picking = side === 'from' ? 'from' : 'to'; openSheet('fxcur'); },
  'fx-choose': choose,
  'fx-swap': () => { const { from, to } = ui.fx; ui.fx.from = to; ui.fx.to = from; renderAll(); },
  'fx-set-to': code => { ui.fx.from = 'GHS'; ui.fx.to = code; renderAll(); $('fx-inp').focus({ preventScroll: true }); }
};

export const inputs = {
  'update-forex': v => { ui.fx.amount = v; renderAll(); }
};

/** Fetch fresh rates if ours are over an hour old, and redraw if they changed. */
function refresh() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  refreshRates().then(changed => { if (changed) renderAll(); });
}

export function init() {
  registerSheet('fxcur', { onOpen: renderPicker });
  initRates();
  refresh();
  onEnter('forex', refresh);
  window.addEventListener('online', refresh);
}
