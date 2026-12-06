import { describe, it, expect } from 'vitest';
import * as S from '../../src/state/selectors.js';
import { DAY } from '../../src/lib/format.js';
import { NOW, seed } from './helpers.js';

const tx = (over) => ({ id: 'x' + Math.random(), ico: '•', name: 'X', cat: 'Food', type: 'card', amt: -10, ts: NOW - 1000, bg: '', ...over });
const empty = () => ({ ...seed(), tx: [], goals: [], locks: [], notifications: [] });

describe('spending windows', () => {
  it('sums spending in the seed for the last 30 days, excluding savings and income', () => {
    // 85+50+38+25+145+300+90+68+55+42+210+65+92+450 from the seed
    expect(S.spendIn(seed(), S.WINDOWS.month, NOW)).toBe(1715);
  });

  it('ignores money in, savings, and anything outside the window', () => {
    const s = empty();
    s.tx = [
      tx({ amt: -100 }),
      tx({ amt: 500, type: 'received', cat: 'Income' }),
      tx({ amt: -200, cat: 'Savings', type: 'savings' }),
      tx({ amt: -70, ts: NOW - 31 * DAY })
    ];
    expect(S.spendIn(s, S.WINDOWS.month, NOW)).toBe(100);
    expect(S.prevSpendIn(s, S.WINDOWS.month, NOW)).toBe(70);
  });

  it('reports budget usage and caps the bar at 100%', () => {
    const s = empty();
    s.budget = 200;
    s.tx = [tx({ amt: -300 })];
    expect(S.budgetUsage(s, NOW)).toMatchObject({ spent: 300, budget: 200, pct: 100, rawPct: 150 });
  });

  it('computes net weekly change', () => {
    const s = empty();
    s.tx = [tx({ amt: -100 }), tx({ amt: 250, type: 'received' }), tx({ amt: -999, ts: NOW - 8 * DAY })];
    expect(S.weekChange(s, NOW)).toBe(150);
  });
});

describe('daily limit', () => {
  it('counts only spending from today, not savings', () => {
    const s = empty();
    s.main.dailyLimit = 1000;
    s.tx = [tx({ amt: -100 }), tx({ amt: -400, cat: 'Savings', type: 'savings' }), tx({ amt: -50, ts: NOW - DAY })];
    expect(S.todayOut(s, NOW)).toBe(100);
    expect(S.dailyLimitLeft(s, NOW)).toBe(900);
  });

  it('never goes below zero', () => {
    const s = empty();
    s.main.dailyLimit = 50;
    s.tx = [tx({ amt: -80 })];
    expect(S.dailyLimitLeft(s, NOW)).toBe(0);
  });
});

describe('categories and charts', () => {
  it('groups by category, sorted by amount, with percentages that add to 100', () => {
    const { rows, total } = S.byCategory(seed(), S.WINDOWS.month, NOW);
    expect(total).toBe(1715);
    expect(rows.map(r => r.name)).toEqual(['Transfers', 'Shopping', 'Bills', 'Food', 'Transport']);
    expect(rows[0]).toMatchObject({ amt: 750, count: 2, color: '#E05A4B', ico: '👤' });
    expect(rows.reduce((a, r) => a + r.pct, 0)).toBeCloseTo(100, 6);
    expect(rows.reduce((a, r) => a + r.amt, 0)).toBe(total);
  });

  it('draws donut arcs that cover exactly the circumference, end to end', () => {
    const { rows } = S.byCategory(seed(), S.WINDOWS.month, NOW);
    const arcs = S.donutArcs(rows, 52);
    const C = 2 * Math.PI * 52;
    expect(arcs.reduce((a, x) => a + x.len, 0)).toBeCloseTo(C, 6);
    for (let i = 1; i < arcs.length; i++) expect(arcs[i].offset).toBeCloseTo(arcs[i - 1].offset - arcs[i - 1].len, 6);
    for (const a of arcs) expect(a.len + a.gap).toBeCloseTo(C, 6);
  });

  it('gives a new category its own segment without any code change', () => {
    const s = empty();
    s.tx = [tx({ cat: 'Health', amt: -40 }), tx({ amt: -60 })];
    const { rows } = S.byCategory(s, S.WINDOWS.month, NOW);
    expect(rows.map(r => r.name)).toEqual(['Food', 'Health']);
    expect(rows[1]).toMatchObject({ color: '#6E8778', ico: '📦', pct: 40 });
  });

  it('builds seven daily bars ending today, scaled to the busiest day', () => {
    const bars = S.weekBars(seed(), NOW);
    expect(bars).toHaveLength(7);
    expect(bars[6].today).toBe(true);
    expect(bars[6].label).toBe('Sun');
    expect(bars[6].value).toBe(85);
    expect(Math.max(...bars.map(b => b.h))).toBe(100);
    expect(Math.min(...bars.map(b => b.h))).toBeGreaterThanOrEqual(4);
  });

  it('finds the top merchant by visits', () => {
    const m = S.topMerchant(seed(), S.WINDOWS.month, NOW);
    expect(m).toMatchObject({ name: 'Shoprite Ghana', visits: 2, total: 295 });
    expect(S.topMerchant(empty(), S.WINDOWS.month, NOW)).toBeNull();
  });
});

describe('lists', () => {
  it('filters history by type, with card purchases under Sent', () => {
    const sent = S.filterTx(seed(), 'sent');
    expect(sent.every(t => t.type === 'sent' || t.type === 'card')).toBe(true);
    expect(S.filterTx(seed(), 'all')).toHaveLength(22);
    expect(S.filterTx(seed(), 'savings').map(t => t.id)).toEqual(['s07']);
  });

  it('orders contacts by most recent activity', () => {
    const order = S.contactsByRecency(seed()).map(c => c.id);
    expect(order.slice(0, 3)).toEqual(['c-abena', 'c-kofi', 'c-yaw']);
  });

  it('derives profile stats without padding', () => {
    expect(S.txStats(seed())).toEqual({ count: 2, total: 750 });
  });

  it('counts unread notifications', () => {
    expect(S.unreadCount(seed())).toBe(2);
  });
});

describe('savings maths', () => {
  it('computes simple interest on a lock to the pesewa', () => {
    expect(S.lockInterest(1000, 8, 30)).toBe(6.58);
    expect(S.lockInterest(1000, 12, 90)).toBe(29.59);
    expect(S.lockInterest(5000, 15, 180)).toBe(369.86);
    expect(S.lockSummary({ amount: 1000, rate: 8, days: 30, ts: NOW })).toEqual({ interest: 6.58, total: 1006.58, maturesAt: NOW + 30 * DAY });
  });

  it('includes locked money in total saved', () => {
    const s = seed();
    expect(S.totalSaved(s)).toBe(2640);
    s.locks.push({ id: 'l1', amount: 500, rate: 8, days: 30, ts: NOW });
    expect(S.totalSaved(s)).toBe(3140);
  });

  it('nets withdrawals against top-ups for money saved this month', () => {
    const s = empty();
    s.tx = [tx({ cat: 'Savings', type: 'savings', amt: -300 }), tx({ cat: 'Savings', type: 'savings', amt: 100 })];
    expect(S.monthSaved(s, NOW)).toBe(200);
  });

  it('works out the auto-save amount from the due date', () => {
    // 1200 left over 12 weeks
    expect(S.autoSaveAmount({ target: 1500, saved: 300, freq: 'weekly', due: NOW + 84 * DAY }, NOW)).toBe(100);
    // no date: fixed number of periods
    expect(S.autoSaveAmount({ target: 1200, freq: 'monthly' }, NOW)).toBe(200);
    // a due date tomorrow still divides into at least one period
    expect(S.autoSaveAmount({ target: 70, freq: 'weekly', due: NOW + DAY }, NOW)).toBe(70);
    expect(S.autoSaveAmount({ target: 1000, freq: 'manual' }, NOW)).toBe(0);
  });

  it('labels auto-save', () => {
    expect(S.autoLabel({ freq: 'weekly', autoAmt: 80 })).toBe('GHS 80 / week');
    expect(S.autoLabel({ freq: 'manual', autoAmt: 0 })).toBe('Manual top-ups');
  });

  it('caps goal progress at 100%', () => {
    expect(S.goalPct({ target: 100, saved: 150 })).toBe(100);
    expect(S.goalRemaining({ target: 100, saved: 150 })).toBe(0);
    expect(S.goalPct({ target: 0, saved: 0 })).toBe(0);
  });
});
