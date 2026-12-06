/*
 * Selectors: everything on screen that is not stored is computed here.
 * All of them are pure functions of (state, now). Nothing here touches the DOM,
 * reads the clock, or mutates the state.
 */
import { DAY, dayKey, round2, money } from '../lib/format.js';
import { CAT_COLOR, CAT_ICO, FREQS } from '../data/catalog.js';

export const WINDOWS = { week: 7 * DAY, month: 30 * DAY, year: 365 * DAY };
export const BUDGET_WINDOW = WINDOWS.month;

/** Money that left the wallet for someone else. Moving money into your own savings is not spending. */
export const isSpend = t => t.amt < 0 && t.cat !== 'Savings';
const sum = (list, f) => round2(list.reduce((a, t) => a + f(t), 0));

export function within(ts, ms, now) {
  return ts >= now - ms && ts <= now;
}

/* ---------- transactions ---------- */

export function sortedTx(state) {
  return state.tx.slice().sort((a, b) => b.ts - a.ts);
}

export function txById(state, id) {
  return state.tx.find(t => t.id === id) || null;
}

/** Which transaction types each history filter chip shows. Card purchases count as money sent. */
export const FILTERS = { all: null, sent: ['sent', 'card'], received: ['received'], bills: ['bill'], savings: ['savings'] };

export function filterTx(state, filter) {
  const allow = FILTERS[filter] ?? null;
  const list = sortedTx(state);
  return allow ? list.filter(t => allow.includes(t.type)) : list;
}

export function pendingTx(state) {
  return state.tx.filter(t => t.pending);
}

/* ---------- spending ---------- */

export function spendIn(state, ms, now) {
  return sum(state.tx.filter(t => isSpend(t) && within(t.ts, ms, now)), t => -t.amt);
}

/** Spending in the window immediately before the current one, for comparisons. */
export function prevSpendIn(state, ms, now) {
  const from = now - 2 * ms, to = now - ms;
  return sum(state.tx.filter(t => isSpend(t) && t.ts >= from && t.ts < to), t => -t.amt);
}

export function budgetUsage(state, now) {
  const spent = spendIn(state, BUDGET_WINDOW, now);
  const budget = state.budget;
  return { spent, budget, pct: budget ? Math.min(100, (spent / budget) * 100) : 0, rawPct: budget ? (spent / budget) * 100 : 0 };
}

/** Net change to the wallet over the last 7 days: in minus out. */
export function weekChange(state, now) {
  return sum(state.tx.filter(t => within(t.ts, WINDOWS.week, now)), t => t.amt);
}

/** Outgoing today that counts against the daily limit (spending, not savings). */
export function todayOut(state, now) {
  const k = dayKey(now);
  return sum(state.tx.filter(t => isSpend(t) && dayKey(t.ts) === k), t => -t.amt);
}

export function dailyLimitLeft(state, now) {
  return Math.max(0, round2(state.main.dailyLimit - todayOut(state, now)));
}

export function byCategory(state, ms, now) {
  const m = new Map();
  let total = 0;
  for (const t of state.tx) {
    if (!isSpend(t) || !within(t.ts, ms, now)) continue;
    const row = m.get(t.cat) || { name: t.cat, amt: 0, count: 0 };
    row.amt = round2(row.amt - t.amt);
    row.count++;
    total = round2(total - t.amt);
    m.set(t.cat, row);
  }
  const rows = [...m.values()].sort((a, b) => b.amt - a.amt || a.name.localeCompare(b.name));
  for (const r of rows) {
    r.pct = total ? (r.amt / total) * 100 : 0;
    r.color = CAT_COLOR[r.name] || CAT_COLOR.Other;
    r.ico = CAT_ICO[r.name] || CAT_ICO.Other;
  }
  return { rows, total };
}

export function txInCategory(state, cat, ms, now) {
  return sortedTx(state).filter(t => isSpend(t) && t.cat === cat && within(t.ts, ms, now));
}

/**
 * Donut arcs for a circle of radius r: one { len, gap, offset } per category,
 * with lengths proportional to spend. The arcs always add up to the circumference.
 */
export function donutArcs(rows, r = 52) {
  const C = 2 * Math.PI * r;
  let off = 0;
  return rows.map(row => {
    const len = (C * row.pct) / 100;
    const arc = { name: row.name, color: row.color, len, gap: C - len, offset: -off };
    off += len;
    return arc;
  });
}

/** Seven bars, oldest first, ending today. h is a percentage of the tallest day (minimum 4 so empty days still show). */
export function weekBars(state, now) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * DAY);
    const k = dayKey(d.getTime());
    const value = sum(state.tx.filter(t => isSpend(t) && dayKey(t.ts) === k), t => -t.amt);
    out.push({ label: d.toLocaleDateString('en-GB', { weekday: 'short' }), long: d.toLocaleDateString('en-GB', { weekday: 'long' }), value, today: i === 0 });
  }
  const max = Math.max(0, ...out.map(o => o.value));
  for (const o of out) o.h = max ? Math.max(4, (o.value / max) * 100) : 4;
  return out;
}

/** The merchant with the most card visits in the window. Ties go to the bigger total. */
export function topMerchant(state, ms, now) {
  const m = new Map();
  for (const t of state.tx) {
    if (t.type !== 'card' || !within(t.ts, ms, now)) continue;
    const row = m.get(t.name) || { name: t.name, ico: t.ico, bg: t.bg, visits: 0, total: 0 };
    row.visits++;
    row.total = round2(row.total - t.amt);
    m.set(t.name, row);
  }
  const rows = [...m.values()].sort((a, b) => b.visits - a.visits || b.total - a.total);
  return rows[0] || null;
}

/* ---------- people and activity ---------- */

export function contactById(state, id) {
  return state.contacts.find(c => c.id === id) || null;
}

/** When you last sent to or received from this contact, or null. */
export function lastActivity(state, contactId) {
  let last = null;
  for (const t of state.tx) if (t.contactId === contactId && (last === null || t.ts > last)) last = t.ts;
  return last;
}

/** Contacts ordered by most recent activity, then by name. */
export function contactsByRecency(state) {
  return state.contacts
    .map(c => ({ ...c, last: lastActivity(state, c.id) }))
    .sort((a, b) => (b.last ?? -1) - (a.last ?? -1) || a.name.localeCompare(b.name));
}

export function txStats(state) {
  const sent = state.tx.filter(t => t.type === 'sent');
  return { count: sent.length, total: sum(sent, t => -t.amt) };
}

export function unreadCount(state) {
  return state.notifications.filter(n => !n.read).length;
}

export function sortedNotifications(state) {
  return state.notifications.slice().sort((a, b) => b.ts - a.ts);
}

export function recentBills(state, n = 3) {
  return sortedTx(state).filter(t => t.type === 'bill').slice(0, n);
}

export function cardTx(state, n = 3) {
  return sortedTx(state).filter(t => t.type === 'card').slice(0, n);
}

/* ---------- savings ---------- */

export function goalById(state, id) {
  return state.goals.find(g => g.id === id) || null;
}

export function goalPct(goal) {
  return goal.target ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
}

export function goalRemaining(goal) {
  return Math.max(0, round2(goal.target - goal.saved));
}

/** Simple interest for a fixed term, rounded to the pesewa. */
export function lockInterest(amount, ratePct, days) {
  return round2((amount * ratePct * days) / (100 * 365));
}

export function lockSummary(lock) {
  const interest = lockInterest(lock.amount, lock.rate, lock.days);
  return { interest, total: round2(lock.amount + interest), maturesAt: lock.ts + lock.days * DAY };
}

export function activeLocks(state) {
  return state.locks.slice().sort((a, b) => a.ts - b.ts);
}

export function lockedTotal(state) {
  return sum(state.locks, l => l.amount);
}

/** Everything set aside: goal balances plus money in locked savings. */
export function totalSaved(state) {
  return round2(state.goals.reduce((a, g) => a + g.saved, 0) + lockedTotal(state));
}

/** Net moved into savings in the last 30 days (top-ups and locks, minus withdrawals). */
export function monthSaved(state, now) {
  return sum(state.tx.filter(t => t.cat === 'Savings' && within(t.ts, BUDGET_WINDOW, now)), t => -t.amt);
}

/**
 * How much to auto-save each period to reach the target by the due date.
 * With no due date it falls back to a fixed number of periods per frequency.
 * Manual goals have no auto-save amount.
 */
export function autoSaveAmount({ target, saved = 0, freq, due }, now) {
  const f = FREQS[freq];
  if (!f || !f.periodDays) return 0;
  const left = Math.max(0, target - saved);
  let periods = f.fallbackPeriods;
  if (due && due > now) periods = Math.max(1, Math.ceil((due - now) / (f.periodDays * DAY)));
  return Math.ceil(left / periods);
}

/** Human copy for the auto-save line on a goal: "GHS 80 / week", "Manual top-ups". */
export function autoLabel(goal) {
  const f = FREQS[goal.freq];
  if (!f || !f.unit || !goal.autoAmt) return 'Manual top-ups';
  return 'GHS ' + money(goal.autoAmt, 0) + ' / ' + f.unit;
}
