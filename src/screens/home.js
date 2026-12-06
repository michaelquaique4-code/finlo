/* Home: balance, spending against budget, cards, quick send, recent activity. */
import { $, setText, setHTML } from '../ui/dom.js';
import { money, ghs, greeting, shortName } from '../lib/format.js';
import { weekChange, budgetUsage, contactsByRecency, sortedTx, unreadCount } from '../state/selectors.js';
import { txList, contactChip, emptyState } from './components.js';

/** Grow a fill bar from zero, so the number reads as progress when the screen appears. */
export function growFill(el, pct) {
  if (!el) return;
  el.style.width = '0%';
  requestAnimationFrame(() => requestAnimationFrame(() => { el.style.width = pct + '%'; }));
}

export function render(state, now) {
  const u = state.user;
  setText('h-av', u.initials);
  setText('h-greet', greeting(now) + ',');
  setText('h-name', shortName(u.name));

  const unread = unreadCount(state);
  $('nbadge').hidden = unread === 0;
  $('notif-btn').setAttribute('aria-label', unread ? 'Notifications, ' + unread + ' unread' : 'Notifications');

  const [whole, dec] = money(state.main.balance, 2).split('.');
  setText('f-bal', whole);
  setText('f-bal-dec', '.' + dec);
  const wc = weekChange(state, now);
  const bc = $('f-balchange');
  bc.textContent = wc === 0 ? 'No change this week' : (wc > 0 ? '▲ +' : '▼ -') + ghs(wc, 0) + ' this week';
  bc.classList.toggle('down', wc < 0);

  const b = budgetUsage(state, now);
  setText('f-spend-used', ghs(b.spent, 0) + ' used');
  setText('f-spend-budget', ghs(b.budget, 0) + ' budget');
  $('spend-fill').style.width = b.pct + '%';
  $('spend-fill').classList.toggle('over', b.rawPct >= 100);
  $('spend-strip').setAttribute('aria-label', 'Spending in the last 30 days: ' + ghs(b.spent, 0) + ' of your ' + ghs(b.budget, 0) + ' budget. Open insights.');

  setText('f-card-main', ghs(state.main.balance, 0));
  setText('f-card-num', '•••• •••• •••• ' + state.card.last4);
  setText('f-card-usd', '$' + money(state.usd.balance, 2));
  $('fc-main').setAttribute('aria-label', 'Finlo main card ending ' + state.card.last4 + ', ' + ghs(state.main.balance, 0) + (state.card.frozen ? ', frozen' : ''));
  $('fc-main').classList.toggle('frozen', state.card.frozen);

  const people = contactsByRecency(state).filter(c => c.fav).slice(0, 5);
  setHTML('qs-row', people.map(c => contactChip(c, 'quick-send', 'qs-contact', 'qs-av', 'qs-name')).join('') +
    '<div class="qs-contact" data-action="open-sheet" data-arg="split" role="button" tabindex="0" aria-label="Split a bill"><div class="qs-av" style="background:var(--surf2);color:var(--ink3);font-size:18px" aria-hidden="true">÷</div><span class="qs-name">Split</span></div>');

  const recent = sortedTx(state).slice(0, 7);
  setHTML('home-tx', recent.length ? txList(recent, now) : emptyState('🧾', 'No activity yet', 'Money you send, receive or save shows up here.'));
}

export function onEnter(state, now) {
  growFill($('spend-fill'), budgetUsage(state, now).pct);
}

/* ---------- first-entry skeleton ---------- */

let skeletonShown = false;

/** On the first visit to Home each session, show a skeleton and then reveal content in a stagger. */
export function skeleton(reduced) {
  const scroll = document.querySelector('#scr-home .scroll');
  if (!scroll || skeletonShown) return;
  skeletonShown = true;
  const kids = [...scroll.children];
  const wrap = document.createElement('div');
  wrap.className = 'sk-wrap';
  wrap.setAttribute('aria-hidden', 'true');
  let html = '<div class="sk" style="height:62px;border-radius:16px;margin-bottom:20px"></div>' +
    '<div class="sk" style="height:13px;width:84px;margin-bottom:12px"></div>' +
    '<div style="display:flex;gap:12px;margin-bottom:22px"><div class="sk" style="width:194px;height:110px;border-radius:20px;flex-shrink:0"></div><div class="sk" style="width:150px;height:110px;border-radius:20px;flex-shrink:0"></div></div>' +
    '<div class="sk" style="height:13px;width:110px;margin-bottom:12px"></div>';
  for (let i = 0; i < 4; i++) {
    html += '<div class="sk-row"><div class="sk sk-circle"></div><div class="sk-lines"><div class="sk" style="height:12px;width:' + (52 + i * 11) + '%"></div><div class="sk" style="height:10px;width:34%"></div></div><div class="sk sk-amt"></div></div>';
  }
  wrap.innerHTML = html;
  scroll.setAttribute('aria-busy', 'true');
  kids.forEach(k => { k.dataset.skHidden = k.style.display; k.style.display = 'none'; });
  scroll.prepend(wrap);
  setTimeout(() => {
    wrap.remove();
    scroll.removeAttribute('aria-busy');
    kids.forEach((k, i) => {
      k.style.display = k.dataset.skHidden || '';
      delete k.dataset.skHidden;
      if (k.id === 'home-error') { k.hidden = navigator.onLine; return; }
      if (reduced) return;
      k.style.opacity = '0';
      k.style.transform = 'translateY(10px)';
      setTimeout(() => {
        k.style.transition = 'opacity .42s cubic-bezier(.4,0,.2,1),transform .52s cubic-bezier(.34,1.3,.64,1)';
        k.style.opacity = '1';
        k.style.transform = 'translateY(0)';
        setTimeout(() => { k.style.transition = ''; k.style.transform = ''; k.style.opacity = ''; }, 600);
      }, i * 55);
    });
  }, reduced ? 120 : 850);
}

export function injectErrorBox() {
  const scroll = document.querySelector('#scr-home .scroll');
  if (!scroll || $('home-error')) return;
  const d = document.createElement('div');
  d.id = 'home-error';
  d.className = 'errbox';
  d.hidden = true;
  d.setAttribute('role', 'alert');
  d.innerHTML = '<span class="err-ico" aria-hidden="true">📡</span><div style="flex:1">' +
    '<div class="err-title">Showing your last synced activity</div>' +
    '<div class="err-body">You are offline, so new transactions may be missing. Anything you send now is queued and goes out automatically when you reconnect.</div>' +
    '<button class="err-btn" type="button" data-action="retry-sync">Try again</button></div>';
  scroll.prepend(d);
}

