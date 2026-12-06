/* Savings: goals with auto-save, and locked savings at a fixed rate. */
import { $, $$, setText, setHTML, esc, fieldError } from '../ui/dom.js';
import { navTo, go } from '../ui/router.js';
import { toast, warn, undoable } from '../ui/feedback.js';
import { openSheet, closeSheet, registerSheet, isOpen } from '../ui/sheets.js';
import { ui, run, getState, now as clockNow, render as renderAll } from '../app.js';
import { createGoal, topUpGoal, withdrawGoal, undoGoalMove, setGoalPaused, startLock } from '../state/mutations.js';
import { goalById, goalPct, goalRemaining, totalSaved, monthSaved, autoLabel, autoSaveAmount, activeLocks, lockSummary, lockInterest } from '../state/selectors.js';
import { LOCK_PLANS, LIMITS, FREQS, lockPlan } from '../data/catalog.js';
import { ghs, dateLabel, daysBetween, parseAmount, DAY } from '../lib/format.js';
import { emptyState } from './components.js';

const grad = c => 'linear-gradient(90deg,' + c + ',' + c + '99)';

/** "Due 15 Jan 2027", "Due in 5 days", "No date set", "Goal reached". */
function goalWhen(g, now) {
  if (goalRemaining(g) <= 0) return 'Goal reached';
  if (!g.due) return 'No date set';
  const d = daysBetween(now, g.due);
  if (d < 0) return 'Was due ' + dateLabel(g.due);
  if (d === 0) return 'Due today';
  if (d <= 14) return 'Due in ' + d + ' day' + (d === 1 ? '' : 's');
  return 'Due ' + dateLabel(g.due);
}

function goalCard(g, now) {
  const pct = goalPct(g);
  const done = goalRemaining(g) <= 0;
  const footer = done
    ? '<div class="goal-auto">✓ Fully funded</div>'
    : g.paused
      ? '<div class="goal-auto paused">❚❚ Auto-save paused</div>'
      : '<div class="goal-auto">' + (g.freq === 'manual' ? 'Manual top-ups' : '▲ Auto-saving ' + esc(autoLabel(g))) + '</div>';
  return '<div class="goal-card" data-action="open-goal" data-arg="' + esc(g.id) + '" role="button" tabindex="0" aria-label="' + esc(g.name + ', ' + Math.round(pct) + '% saved, ' + ghs(g.saved, 0) + ' of ' + ghs(g.target, 0)) + '">' +
    '<div class="goal-top"><div class="goal-ico" style="background:' + esc(g.color) + '1a" aria-hidden="true">' + esc(g.ico) + '</div>' +
    '<div><div class="goal-pct">' + Math.round(pct) + '%</div><div class="goal-eta">' + esc(goalWhen(g, now)) + '</div></div></div>' +
    '<div class="goal-name">' + esc(g.name) + '</div>' +
    '<div class="goal-saved-lbl">' + ghs(g.saved, 0) + ' of ' + ghs(g.target, 0) + ' saved</div>' +
    '<div class="goal-track"><div class="goal-fill" style="width:' + pct.toFixed(1) + '%;background:' + grad(g.color) + '"></div></div>' +
    '<div class="goal-footer"><span class="goal-saved-amt">' + ghs(g.saved, 0) + '</span><span class="goal-target">of ' + ghs(g.target, 0) + '</span></div>' +
    footer + '</div>';
}

function lockCard(p) {
  return '<div class="lock-card"><div class="lock-top"><div class="lock-ico" style="background:' + p.bg + '" aria-hidden="true">' + p.ico + '</div>' +
    '<div><div class="lock-name">' + esc(p.name) + '</div><div class="lock-desc">' + esc(p.desc) + '</div></div></div>' +
    '<div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lock-rate">' + p.rate + '% p.a.</div><div class="lock-rate-lbl">Interest rate</div></div>' +
    '<button class="lock-cta" type="button" data-action="open-lock" data-arg="' + p.days + '" aria-label="Start a ' + p.days + '-day lock at ' + p.rate + '%">Start saving</button></div></div>';
}

function activeLockRow(l, now) {
  const { interest, total, maturesAt } = lockSummary(l);
  const left = Math.max(0, daysBetween(now, maturesAt));
  const pct = Math.min(100, ((now - l.ts) / (l.days * DAY)) * 100);
  return '<div class="lock-live"><div class="lock-live-top"><span class="lock-live-amt">' + ghs(l.amount) + '</span><span class="lock-live-rate">' + l.days + ' days · ' + l.rate + '%</span></div>' +
    '<div class="goal-track"><div class="goal-fill" style="width:' + pct.toFixed(1) + '%;background:' + grad('#3DAA78') + '"></div></div>' +
    '<div class="lock-live-meta"><span>Matures ' + esc(dateLabel(maturesAt)) + (left ? ' · ' + left + ' day' + (left === 1 ? '' : 's') + ' left' : '') + '</span><span class="lock-live-int">+' + ghs(interest) + '</span></div>' +
    '<div class="lock-live-meta"><span>You receive</span><span>' + ghs(total) + '</span></div></div>';
}

export function render(state, now) {
  // tabs
  for (const t of ['goals', 'locked']) {
    const on = ui.saveTab === t;
    const tab = $(t === 'goals' ? 'svtab-goals' : 'svtab-locked');
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $('sv-panel-' + t).style.display = on ? '' : 'none';
  }

  setText('f-saved', ghs(totalSaved(state), 0));
  const ms = monthSaved(state, now);
  setText('f-saved-change', ms === 0 ? 'Nothing moved this month' : (ms > 0 ? '▲ +' : '▼ -') + ghs(ms, 0) + ' this month');
  const active = state.goals.filter(g => !g.paused && goalRemaining(g) > 0).length;
  setText('f-goalcount', active + ' active goal' + (active === 1 ? '' : 's'));

  setHTML('goals-list', state.goals.length
    ? state.goals.map(g => goalCard(g, now)).join('')
    : emptyState('🎯', 'No goals yet', 'Give your saving a name and a date. Finlo works out how much to put aside and does it for you.'));

  const locks = activeLocks(state);
  setHTML('lock-active', locks.length
    ? '<div class="sec-hdr" style="margin-bottom:12px"><span class="sec-title">Your locked savings</span></div>' + locks.map(l => activeLockRow(l, now)).join('')
    : '');
  setHTML('lock-plans', LOCK_PLANS.map(lockCard).join(''));

  if (isOpen('goal')) renderGoalSheet(state, now, false);
  if (isOpen('lock')) calcLock();
}

/* ---------- goal detail ---------- */

function renderGoalSheet(state, now, fromZero) {
  const g = goalById(state, ui.goalId);
  if (!g) return;
  const pct = goalPct(g), rem = goalRemaining(g), done = rem <= 0;
  setText('gd-title', g.name);
  setText('gd-ico', g.ico);
  setText('gd-pct', Math.round(pct) + '%');
  setText('gd-sub', ghs(g.saved, 0) + ' of ' + ghs(g.target, 0));
  const bar = $('gd-bar');
  bar.style.background = grad(g.color);
  if (fromZero) {
    bar.style.width = '0%';
    setTimeout(() => { bar.style.width = pct + '%'; }, 120);
  } else bar.style.width = pct + '%';
  setText('gd-target', ghs(g.target, 0));
  setText('gd-saved', ghs(g.saved));
  setText('gd-remaining', ghs(rem));
  setText('gd-eta', g.due ? dateLabel(g.due) : 'No date set');
  setText('gd-auto', g.paused ? 'Paused' : autoLabel(g));

  let status = '';
  if (done) status = '🎉 You reached this goal. Move it to your wallet whenever you are ready.';
  else if (g.paused) status = 'Auto-save is paused. Top up by hand, or resume it below.';
  else if (g.due && g.freq !== 'manual') {
    const need = autoSaveAmount(g, now);
    if (need > g.autoAmt) status = 'To finish on time you need about ' + ghs(need, 0) + ' per ' + FREQS[g.freq].unit + '.';
  }
  const st = $('gd-status');
  st.textContent = status;
  st.hidden = !status;

  $('gd-amt').disabled = done;
  $('gd-topup').disabled = done;
  $('gd-topup').textContent = done ? 'Goal reached' : 'Top up now';
  const pause = $('gd-pause');
  pause.textContent = g.paused ? 'Resume auto-save' : 'Pause auto-save';
  pause.style.color = g.paused ? 'var(--fm)' : 'var(--red)';
  pause.hidden = done || g.freq === 'manual';
  const w = document.querySelector('#sh-goal [data-action="withdraw-goal"]');
  w.setAttribute('aria-disabled', String(g.saved <= 0));
}

function openGoal(id) {
  return openSheet('goal', id);
}

function topUp() {
  const amount = $('gd-amt').value;
  const r = run(topUpGoal, { goalId: ui.goalId, amount });
  if (!r.ok) {
    fieldError('gd-amt', r.error);
    warn(r.error);
    $('gd-amt').focus();
    return;
  }
  closeSheet('goal');
  undoable(ghs(r.amount, 0) + ' added to ' + r.goal.name, () => {
    const u = run(undoGoalMove, r.undo);
    toast(u.ok ? 'Top-up reversed' : u.error, u.ok ? '↩️' : '⚠️');
  });
}

function withdraw() {
  const g = goalById(getState(), ui.goalId);
  if (!g) return;
  const r = run(withdrawGoal, { goalId: g.id });
  if (!r.ok) { warn(r.error); return; }
  closeSheet('goal');
  undoable(ghs(r.amount, 0) + ' moved to your wallet', () => {
    const u = run(undoGoalMove, r.undo);
    toast(u.ok ? 'Moved back to ' + g.name : u.error, u.ok ? '↩️' : '⚠️');
  });
}

function togglePause() {
  const g = goalById(getState(), ui.goalId);
  if (!g) return;
  const paused = !g.paused;
  run(setGoalPaused, { goalId: g.id, paused });
  closeSheet('goal');
  setTimeout(() => {
    undoable(paused ? 'Auto-save paused for ' + g.name : 'Auto-save resumed for ' + g.name, () => {
      run(setGoalPaused, { goalId: g.id, paused: !paused });
    });
  }, 220);
}

/* ---------- new goal ---------- */

function goalPreview() {
  const target = parseAmount($('ng-target').value);
  const date = $('ng-date').value;
  const freq = ui.newGoal.freq;
  const hint = $('ng-hint');
  hint.classList.remove('bad');
  for (const id of ['ng-name', 'ng-target', 'ng-date']) fieldError(id, '');
  if (!target || freq === 'manual') {
    hint.textContent = freq === 'manual' ? 'You will top this goal up yourself.' : '';
    return;
  }
  const due = date ? new Date(date + 'T00:00:00').getTime() : null;
  const amt = autoSaveAmount({ target, saved: 0, freq, due }, clockNow());
  hint.textContent = 'Finlo will save ' + ghs(amt, 0) + ' every ' + FREQS[freq].unit + (due ? ' to reach it by ' + dateLabel(due) : '') + '.';
}

function selEmoji(_arg, el) {
  ui.newGoal.ico = el.textContent.trim();
  $$('#emoji-row .emoji-btn').forEach(b => {
    b.classList.toggle('sel', b === el);
    b.setAttribute('aria-pressed', String(b === el));
  });
}

function selFreq(freq) {
  ui.newGoal.freq = freq;
  $$('#freq-row .freq-btn').forEach(b => {
    const on = b.getAttribute('data-arg') === freq;
    b.classList.toggle('sel', on);
    b.setAttribute('aria-pressed', String(on));
  });
  goalPreview();
}

const NG_FIELD = { name: 'ng-name', target: 'ng-target', due: 'ng-date' };

function create() {
  const r = run(createGoal, { name: $('ng-name').value, ico: ui.newGoal.ico, target: $('ng-target').value, due: $('ng-date').value || null, freq: ui.newGoal.freq });
  if (!r.ok) {
    const hint = $('ng-hint');
    hint.textContent = r.error;
    hint.classList.add('bad');
    const id = NG_FIELD[r.field];
    if (id) { fieldError(id, ' '); $(id).focus(); }
    return;
  }
  closeSheet('newgoal');
  ui.saveTab = 'goals';
  renderAll();
  toast('Goal created: ' + r.goal.name, '🎯');
}

function resetNewGoal() {
  for (const id of ['ng-name', 'ng-target', 'ng-date']) { $(id).value = ''; fieldError(id, ''); }
  const first = document.querySelector('#emoji-row .emoji-btn');
  selEmoji(null, first);
  selFreq('weekly');
  $('ng-hint').textContent = '';
  const tomorrow = new Date(clockNow() + DAY);
  $('ng-date').min = tomorrow.toISOString().slice(0, 10);
}

/* ---------- locked savings ---------- */

function selLock(days) {
  ui.lockDays = Number(days);
  calcLock();
}

function calcLock() {
  const plan = lockPlan(ui.lockDays) || LOCK_PLANS[0];
  setHTML('lock-row', LOCK_PLANS.map(p =>
    '<button class="freq-btn' + (p.days === plan.days ? ' sel' : '') + '" type="button" data-action="sel-lock" data-arg="' + p.days + '" aria-pressed="' + (p.days === plan.days) + '">' + p.days + ' days · ' + p.rate + '%</button>').join(''));
  const raw = $('lock-amt').value;
  const n = parseAmount(raw);
  const amt = Number.isNaN(n) ? 0 : n;
  const interest = lockInterest(amt, plan.rate, plan.days);
  setText('lock-principal', ghs(amt));
  setText('lock-interest', '+ ' + ghs(interest));
  setText('lock-total', ghs(amt + interest));
  const ld = $('lock-date');
  if (raw && Number.isNaN(n)) { ld.textContent = 'Use an amount like 500 or 1,250.50'; ld.classList.add('bad'); }
  else if (amt && amt < LIMITS.lockMin) { ld.textContent = 'The minimum is ' + ghs(LIMITS.lockMin, 0); ld.classList.add('bad'); }
  else {
    ld.classList.remove('bad');
    ld.textContent = 'Matures ' + dateLabel(clockNow() + plan.days * DAY) + ' at ' + plan.rate + '% p.a.';
  }
}

function lock() {
  const r = run(startLock, { amount: $('lock-amt').value, days: ui.lockDays });
  if (!r.ok) {
    warn(r.error);
    $('lock-amt').focus();
    return;
  }
  closeSheet('lock');
  ui.saveTab = 'locked';
  renderAll();
  toast(ghs(r.lock.amount, 0) + ' locked until ' + dateLabel(r.maturesAt), '🔒');
}

function savingsHistory() {
  ui.pendingFilter = 'savings';
  go('txhistory');
}

export const actions = {
  'set-save-tab': t => { ui.saveTab = t; renderAll(); },
  'open-goal': openGoal,
  'top-up-goal': topUp,
  'withdraw-goal': withdraw,
  'pause-goal': togglePause,
  'sel-emoji': selEmoji,
  'sel-freq': selFreq,
  'create-goal': create,
  'open-lock': days => { ui.lockDays = Number(days) || 30; openSheet('lock'); },
  'sel-lock': selLock,
  'start-lock': lock,
  'savings-history': savingsHistory,
  'goal-in-save': id => { navTo('save'); ui.saveTab = 'goals'; renderAll(); openGoal(id); }
};

export const inputs = {
  'calc-lock': calcLock,
  'goal-preview': goalPreview
};

export function init() {
  registerSheet('goal', {
    onOpen(id) {
      if (!goalById(getState(), id)) return false;
      ui.goalId = id;
      $('gd-amt').value = '';
      fieldError('gd-amt', '');
      renderGoalSheet(getState(), clockNow(), true);
    },
    onClose() { $('gd-bar').style.width = '0%'; }
  });
  registerSheet('newgoal', { onOpen: resetNewGoal });
  registerSheet('lock', {
    onOpen() { $('lock-amt').value = ''; calcLock(); }
  });
  for (const id of ['ng-name', 'ng-target', 'ng-date']) $(id).setAttribute('data-input', 'goal-preview');
  $('ng-date').addEventListener('change', goalPreview);
  // Enter in the top-up field tops up.
  $('gd-amt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); topUp(); } });
  $('lock-amt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lock(); } });
  // Arrow keys between Goals and Locked savings tabs.
  document.querySelector('#scr-save [role=tablist]').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    ui.saveTab = ui.saveTab === 'goals' ? 'locked' : 'goals';
    renderAll();
    $(ui.saveTab === 'goals' ? 'svtab-goals' : 'svtab-locked').focus();
  });
}

