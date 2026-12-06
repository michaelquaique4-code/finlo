/* Notifications, grouped by day. Each one links to what it is about. */
import { $, setHTML, esc } from '../ui/dom.js';
import { navTo, go } from '../ui/router.js';
import { toast } from '../ui/feedback.js';
import { openSheet } from '../ui/sheets.js';
import { run, getState, render as renderAll, ui } from '../app.js';
import { markAllRead, markRead } from '../state/mutations.js';
import { sortedNotifications, unreadCount, txById, goalById } from '../state/selectors.js';
import { groupLabel, timeLabel } from '../lib/format.js';
import { emptyState } from './components.js';

export function render(state, now) {
  const list = sortedNotifications(state);
  let html = '', last = null;
  for (const n of list) {
    const g = groupLabel(n.ts, now);
    if (g !== last) {
      html += '<div class="notif-div">' + esc(g) + '</div>';
      last = g;
    }
    html += '<div class="notif-item' + (n.read ? '' : ' unread') + '" data-action="open-notif" data-arg="' + esc(n.id) + '" role="button" tabindex="0" aria-label="' + esc((n.read ? '' : 'Unread. ') + n.title + '. ' + n.body) + '">' +
      '<div class="notif-ico" style="background:' + esc(n.bg) + '" aria-hidden="true">' + esc(n.ico) + '</div>' +
      '<div class="notif-body"><div class="notif-title">' + esc(n.title) + '</div><div class="notif-desc">' + esc(n.body) + '</div>' +
      '<div class="notif-time">' + esc(g + ' · ' + timeLabel(n.ts)) + '</div></div>' +
      (n.read ? '' : '<div class="notif-dot" aria-hidden="true"></div>') + '</div>';
  }
  setHTML('notif-list', html || emptyState('🔔', 'All caught up', 'Payments, goals and security alerts will show up here.'));
  const unread = unreadCount(state);
  $('mark-read-btn').disabled = unread === 0;
}

function open(id) {
  const r = run(markRead, { id });
  if (!r.ok) return;
  const link = r.notification.link || {};
  const s = getState();
  if (link.tx && txById(s, link.tx)) openSheet('tx', link.tx);
  else if (link.goal && goalById(s, link.goal)) {
    navTo('save');
    ui.saveTab = 'goals';
    renderAll();
    openSheet('goal', link.goal);
  } else if (link.screen) go(link.screen);
  else if (link.toast) toast(link.toast, 'ℹ️');
}

function readAll() {
  const r = run(markAllRead);
  if (r.ok && r.count) toast(r.count + ' notification' + (r.count === 1 ? '' : 's') + ' marked as read');
}

export const actions = {
  'open-notif': open,
  'mark-all-read': readAll
};
