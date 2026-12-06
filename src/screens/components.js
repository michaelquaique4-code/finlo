/* Shared row markup. Every string interpolated from state goes through esc(). */
import { esc } from '../ui/dom.js';
import { money, groupLabel, timeLabel, firstName } from '../lib/format.js';

/** Gold text on a pale gold tint fails contrast, so it darkens a step. */
export const avText = color => (color === '#E8A020' ? '#C8881A' : color);
export const avStyle = (color, alpha = '20') => 'background:' + esc(color) + alpha + ';color:' + esc(avText(color));

export function txStatus(t) {
  if (t.pending) return '<div class="tx-st tx-queued">Queued</div>';
  return '<div class="tx-st">' + (t.amt > 0 ? 'Received' : 'Completed') + '</div>';
}

/** One transaction row. meta overrides the second line. */
export function txRow(t, { meta, status = true } = {}) {
  const pos = t.amt > 0;
  const sub = meta ?? (esc(t.cat) + ' · ' + timeLabel(t.ts));
  return '<div class="txr" data-action="open-tx" data-arg="' + esc(t.id) + '" role="button" tabindex="0" ' +
    'aria-label="' + esc(t.name + ', ' + (pos ? 'plus ' : 'minus ') + 'GHS ' + money(Math.abs(t.amt), 2) + ', ' + timeLabel(t.ts) + (t.pending ? ', queued' : '')) + '">' +
    '<div class="tx-ico" style="background:' + esc(t.bg) + '" aria-hidden="true">' + esc(t.ico) + '</div>' +
    '<div class="tx-body"><div class="tx-name">' + esc(t.name) + '</div><div class="tx-meta">' + sub + '</div></div>' +
    '<div class="tx-right"><div class="tx-amt ' + (pos ? 'pos' : 'neg') + '">' + (pos ? '+' : '-') + 'GHS ' + money(Math.abs(t.amt), 0) + '</div>' +
    (status ? txStatus(t) : '') + '</div></div>';
}

/** Rows grouped under "Today", "Yesterday", "3 Dec" headers. */
export function txList(list, now) {
  let html = '', last = null;
  for (const t of list) {
    const g = groupLabel(t.ts, now);
    if (g !== last) {
      html += '<div class="tx-date">' + esc(g) + '</div>';
      last = g;
    }
    html += txRow(t);
  }
  return html;
}

export function contactChip(c, action, cls = 'contact-chip', av = 'chip-av', nm = 'chip-nm') {
  return '<div class="' + cls + '" data-action="' + action + '" data-arg="' + esc(c.id) + '" role="button" tabindex="0" aria-label="' + esc(c.name) + '">' +
    '<div class="' + av + '" style="' + avStyle(c.color, cls === 'qs-contact' ? '21' : '1f') + '" aria-hidden="true">' + esc(c.ini) + '</div>' +
    '<span class="' + nm + '">' + esc(firstName(c.name)) + '</span></div>';
}

export function emptyState(ico, title, body) {
  return '<div class="empty"><div class="empty-ico" aria-hidden="true">' + ico + '</div><div class="empty-title">' + esc(title) + '</div><div class="empty-body">' + esc(body) + '</div></div>';
}

