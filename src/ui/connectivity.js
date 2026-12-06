/*
 * Online / offline status. Offline transfers are debited and recorded straight
 * away with pending: true. When the browser reports it is back online, the
 * queue "syncs": in this build that clears the flag after a short delay, which
 * is where a real client would replay the queue against the API.
 */
import { $ } from './dom.js';
import { run, getState } from '../app.js';
import { syncPending } from '../state/mutations.js';
import { pendingTx } from '../state/selectors.js';

let hideTimer = 0, syncTimer = 0;
const SYNC_DELAY = 1800;

function setStatus(mode, text, autohide) {
  const bar = $('appstatus');
  if (!bar) return;
  bar.className = 'statusbar-app ' + mode + ' show';
  $('phone').classList.add('statusbar-on');
  $('status-text').textContent = text;
  $('status-dot').style.display = mode === 'synced' ? 'none' : '';
  clearTimeout(hideTimer);
  if (autohide) hideTimer = setTimeout(hideStatus, autohide);
}

export function hideStatus() {
  $('appstatus')?.classList.remove('show');
  $('phone')?.classList.remove('statusbar-on');
}

const pendingCount = () => pendingTx(getState()).length;

export function isOnline() {
  return navigator.onLine;
}

export function showOffline() {
  const n = pendingCount();
  setStatus('offline', n ? 'Offline · ' + n + ' waiting to send' : 'Offline · you can still send');
  const e = $('home-error');
  if (e) e.hidden = false;
}

export function goOnline() {
  const e = $('home-error');
  if (e) e.hidden = true;
  const n = pendingCount();
  clearTimeout(syncTimer);
  if (!n) {
    setStatus('synced', 'Back online ✓', 1800);
    return;
  }
  setStatus('syncing', 'Syncing ' + n + ' transfer' + (n > 1 ? 's' : '') + '...');
  syncTimer = setTimeout(() => {
    if (!navigator.onLine) { showOffline(); return; }
    run(syncPending);
    setStatus('synced', 'All changes synced ✓', 2200);
  }, SYNC_DELAY);
}

export function retrySync() {
  if (navigator.onLine) goOnline();
  else setStatus('offline', 'Still offline · will retry automatically');
}

/** Keep the banner's count honest after something is queued. */
export function refreshOffline() {
  if (!navigator.onLine) showOffline();
}

export function initConnectivity() {
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', goOnline);
  if (!navigator.onLine) showOffline();
  else if (pendingCount()) goOnline(); // queued last session, online now: send them
}
