import { describe, it, expect } from 'vitest';
import * as M from '../../src/state/mutations.js';
import * as S from '../../src/state/selectors.js';
import { DAY } from '../../src/lib/format.js';
import { NOW, seed, ctx, snap } from './helpers.js';

/** Run a mutation that should fail and prove it changed nothing. */
function rejects(mutation, state, input, c = ctx()) {
  const before = snap(state);
  const r = mutation(state, input, c);
  expect(r.ok).toBe(false);
  expect(typeof r.error).toBe('string');
  expect(r.error).not.toMatch(/[–—]/); // house style: no en or em dashes in UI copy
  expect(snap(state)).toEqual(before);
  return r;
}

describe('sendMoney', () => {
  it('debits the wallet and records a transfer linked to the contact', () => {
    const s = seed();
    const r = M.sendMoney(s, { contactId: 'c-abena', amount: '150.50', note: ' lunch ' }, ctx());
    expect(r.ok).toBe(true);
    expect(s.main.balance).toBe(4669.5);
    expect(r.tx).toMatchObject({ type: 'sent', cat: 'Transfers', amt: -150.5, contactId: 'c-abena', name: 'Sent to Abena Boateng', note: 'lunch', ts: NOW });
    expect(r.tx.pending).toBeUndefined();
  });

  it('never accumulates float error', () => {
    const s = seed();
    s.main.balance = 0.3;
    M.sendMoney(s, { contactId: 'c-kofi', amount: 0.1 }, ctx());
    M.sendMoney(s, { contactId: 'c-kofi', amount: 0.2 }, ctx());
    expect(s.main.balance).toBe(0);
  });

  it('rejects bad amounts, overdrafts and the single transfer cap', () => {
    const s = seed();
    rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '' });
    rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '0' });
    rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '12.345' });
    expect(rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '2500' }).error).toBe('A single transfer can be up to GHS 2,000.');
    s.main.balance = 100;
    expect(rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '150' }).error).toBe('Not enough balance. You have GHS 100.00.');
  });

  it('enforces the stored daily limit, not a hardcoded one', () => {
    const s = seed();
    s.main.dailyLimit = 1000; // 85 already spent today in the seed
    const r = rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '950' });
    expect(r.error).toBe('That is over your daily limit. You can spend GHS 915.00 more today.');
    expect(M.sendMoney(s, { contactId: 'c-abena', amount: '915' }, ctx()).ok).toBe(true);
    expect(rejects(M.sendMoney, s, { contactId: 'c-abena', amount: '1' }).error).toMatch(/reached your daily limit of GHS 1,000/);
  });

  it('can send to someone who is not a contact', () => {
    const s = seed();
    const r = M.sendMoney(s, { recipient: { name: '024 555 1234', handle: '+233 24 555 1234' }, amount: 20 }, ctx());
    expect(r.ok).toBe(true);
    expect(r.tx).toMatchObject({ name: 'Sent to 024 555 1234', to: '+233 24 555 1234' });
    rejects(M.sendMoney, s, { recipient: { name: '  ' }, amount: 20 });
  });

  it('queues offline transfers and clears them on sync', () => {
    const s = seed();
    const r = M.sendMoney(s, { contactId: 'c-ama', amount: 40, offline: true }, ctx());
    expect(r.pending).toBe(true);
    expect(S.pendingTx(s)).toHaveLength(1);
    expect(s.main.balance).toBe(4780); // debited immediately so it cannot be double spent
    expect(M.syncPending(s)).toEqual({ ok: true, count: 1 });
    expect(S.pendingTx(s)).toHaveLength(0);
  });
});

describe('payBill', () => {
  it('pays, masks the account, issues a token for prepaid power, and notifies', () => {
    const s = seed();
    const r = M.payBill(s, { billerId: 'ecg', account: '0123 456 789', amount: '50' }, ctx());
    expect(r.ok).toBe(true);
    expect(r.token).toBe('5000-5000-5000');
    expect(r.tx).toMatchObject({ billerId: 'ecg', account: '••••6789', amt: -50, type: 'bill' });
    expect(s.notifications.at(-1)).toMatchObject({ title: 'Bill paid successfully', read: false, link: { tx: r.tx.id } });
    expect(s.main.balance).toBe(4770);
  });

  it('only issues tokens where the biller uses them', () => {
    const r = M.payBill(seed(), { billerId: 'dstv', account: '1234567', amount: 90 }, ctx());
    expect(r.token).toBeNull();
    expect(r.tx.token).toBeUndefined();
  });

  it('names the missing field', () => {
    const s = seed();
    expect(rejects(M.payBill, s, { billerId: 'ecg', account: '', amount: 50 })).toMatchObject({ field: 'account', error: 'Enter your meter number' });
    expect(rejects(M.payBill, s, { billerId: 'ecg', account: '12', amount: 50 }).field).toBe('account');
    expect(rejects(M.payBill, s, { billerId: 'ecg', account: '123456', amount: 'x' }).field).toBe('amount');
    rejects(M.payBill, s, { billerId: 'nope', account: '123456', amount: 5 });
  });
});

describe('addMoney', () => {
  it('credits the wallet', () => {
    const s = seed();
    const r = M.addMoney(s, { method: 'momo', amount: '500' }, ctx());
    expect(r.ok).toBe(true);
    expect(s.main.balance).toBe(5320);
    expect(r.tx).toMatchObject({ amt: 500, type: 'received', name: 'Added via MTN MoMo' });
    rejects(M.addMoney, s, { method: 'momo', amount: '' });
    rejects(M.addMoney, s, { method: 'cash', amount: '10' });
  });
});

describe('goals', () => {
  it('creates a goal with an auto-save amount worked out from the date', () => {
    const s = seed();
    const r = M.createGoal(s, { name: ' New laptop ', ico: '💼', target: '1500', due: NOW + 84 * DAY, freq: 'weekly' }, ctx());
    expect(r.ok).toBe(true);
    expect(r.goal).toMatchObject({ name: 'New laptop', target: 1500, saved: 0, autoAmt: 125, freq: 'weekly', paused: false });
  });

  it('accepts a date string from the date input', () => {
    const r = M.createGoal(seed(), { name: 'Trip', target: 100, due: '2027-01-01', freq: 'monthly' }, ctx());
    expect(r.goal.due).toBe(new Date('2027-01-01T00:00:00').getTime());
  });

  it('rejects a missing name, bad target or past date', () => {
    const s = seed();
    expect(rejects(M.createGoal, s, { name: '', target: 100 }).field).toBe('name');
    expect(rejects(M.createGoal, s, { name: 'X', target: '0' }).field).toBe('target');
    expect(rejects(M.createGoal, s, { name: 'X', target: 100, due: '2020-01-01' }).field).toBe('due');
  });

  it('tops up a goal, and will not overfund it', () => {
    const s = seed();
    const r = M.topUpGoal(s, { goalId: 'g-iphone', amount: '100' }, ctx());
    expect(r.ok).toBe(true);
    expect(S.goalById(s, 'g-iphone').saved).toBe(1300);
    expect(s.main.balance).toBe(4720);
    // 240 left: the old prototype took the money and silently capped the goal
    expect(rejects(M.topUpGoal, s, { goalId: 'g-iphone', amount: '300' }).error).toBe('Only GHS 240.00 left to reach this goal. Top up that much or less.');
  });

  it('undoes the exact top-up, even after other activity', () => {
    const s = seed();
    const before = snap(s);
    const top = M.topUpGoal(s, { goalId: 'g-trip', amount: 50 }, ctx());
    const later = M.sendMoney(s, { contactId: 'c-kofi', amount: 10 }, ctx());
    expect(M.undoGoalMove(s, top.undo).ok).toBe(true);
    expect(S.goalById(s, 'g-trip').saved).toBe(520);
    expect(s.tx.find(t => t.id === later.tx.id)).toBeTruthy(); // the later transfer survives
    expect(s.tx.find(t => t.id === top.tx.id)).toBeUndefined();
    expect(s.main.balance).toBe(before.main.balance - 10);
    expect(M.undoGoalMove(s, top.undo).ok).toBe(false); // second undo is a no-op
  });

  it('moves a goal back to the wallet, and undoes that', () => {
    const s = seed();
    const w = M.withdrawGoal(s, { goalId: 'g-trip' }, ctx());
    expect(w).toMatchObject({ ok: true, amount: 520 });
    expect(s.main.balance).toBe(5340);
    expect(S.goalById(s, 'g-trip').saved).toBe(0);
    rejects(M.withdrawGoal, s, { goalId: 'g-trip' });
    M.undoGoalMove(s, w.undo);
    expect(s.main.balance).toBe(4820);
    expect(S.goalById(s, 'g-trip').saved).toBe(520);
  });

  it('pauses and resumes', () => {
    const s = seed();
    M.setGoalPaused(s, { goalId: 'g-trip', paused: true });
    expect(S.goalById(s, 'g-trip').paused).toBe(true);
    M.setGoalPaused(s, { goalId: 'g-trip', paused: false });
    expect(S.goalById(s, 'g-trip').paused).toBe(false);
  });
});

describe('locked savings', () => {
  it('locks money at the plan rate and pays out principal plus interest at maturity', () => {
    const s = seed();
    const r = M.startLock(s, { amount: '1000', days: 30 }, ctx());
    expect(r).toMatchObject({ ok: true, interest: 6.58, total: 1006.58 });
    expect(s.main.balance).toBe(3820);
    expect(S.totalSaved(s)).toBe(3640);

    expect(M.matureLocks(s, {}, ctx(NOW + 29 * DAY)).count).toBe(0);
    expect(M.matureLocks(s, {}, ctx(NOW + 30 * DAY)).count).toBe(1);
    expect(s.locks).toHaveLength(0);
    expect(s.main.balance).toBe(4826.58);
    expect(s.notifications.at(-1).title).toBe('Locked savings matured');
  });

  it('enforces the minimum and the balance', () => {
    const s = seed();
    expect(rejects(M.startLock, s, { amount: '20', days: 30 }).error).toBe('Minimum lock amount is GHS 50');
    rejects(M.startLock, s, { amount: '100000', days: 30 });
    rejects(M.startLock, s, { amount: '100', days: 45 });
  });
});

describe('requests and splitting', () => {
  it('splits to the pesewa, giving leftovers to you', () => {
    expect(M.splitEvenly(100, 3)).toEqual([33.34, 33.33, 33.33]);
    expect(M.splitEvenly(200, 4)).toEqual([50, 50, 50, 50]);
    expect(M.splitEvenly(0.05, 4)).toEqual([0.02, 0.01, 0.01, 0.01]);
    for (const [t, n] of [[99.99, 4], [1234.56, 7], [0.01, 3]]) {
      expect(M.splitEvenly(t, n).reduce((a, b) => Math.round((a + b) * 100) / 100, 0)).toBe(t);
    }
  });

  it('creates one request per person with a share', () => {
    const s = seed();
    const r = M.splitBill(s, { total: '200', shares: [{ contactId: 'c-abena', amount: '50' }, { contactId: 'c-kofi', amount: '50' }, { contactId: 'c-efua', amount: '' }] }, ctx());
    expect(r).toMatchObject({ ok: true, yourShare: 100 });
    expect(s.requests).toHaveLength(2);
  });

  it('rejects shares that exceed the total', () => {
    const s = seed();
    rejects(M.splitBill, s, { total: '100', shares: [{ contactId: 'c-abena', amount: '80' }, { contactId: 'c-kofi', amount: '30' }] });
    rejects(M.splitBill, s, { total: '100', shares: [{ contactId: 'c-abena', amount: '' }] });
    rejects(M.splitBill, s, { total: '', shares: [] });
  });

  it('records a money request', () => {
    const s = seed();
    const r = M.requestMoney(s, { contactId: 'c-efua', amount: '75', note: 'Dinner' }, ctx());
    expect(r.request).toMatchObject({ contactId: 'c-efua', amount: 75, note: 'Dinner', status: 'pending' });
    rejects(M.requestMoney, s, { contactId: 'c-nobody', amount: '75' });
  });
});

describe('account', () => {
  it('creates an account and derives everything from the name', () => {
    const s = seed();
    const r = M.createAccount(s, { name: '  Ama   Serwaa Owusu ', phone: '055 123 4567', email: '' });
    expect(r.ok).toBe(true);
    expect(s.user).toEqual({ name: 'Ama Serwaa Owusu', first: 'Ama', initials: 'AO', handle: '@ama.o', phone: '+233 55 123 4567', email: '' });
  });

  it('points at the field that needs fixing', () => {
    const s = seed();
    expect(rejects(M.createAccount, s, { name: '', phone: '0240000000' }).field).toBe('name');
    expect(rejects(M.createAccount, s, { name: 'Ama 2', phone: '0240000000' }).field).toBe('name');
    expect(rejects(M.createAccount, s, { name: 'Ama', phone: '123' }).field).toBe('phone');
    expect(rejects(M.createAccount, s, { name: 'Ama', phone: '0240000000', email: 'nope' }).field).toBe('email');
  });

  it('tracks onboarding', () => {
    const s = seed();
    expect(s.session.onboarded).toBe(false);
    M.completeOnboarding(s);
    expect(s.session.onboarded).toBe(true);
    M.signOut(s);
    expect(s.session.onboarded).toBe(false);
  });
});

describe('limits, card and settings', () => {
  it('flags limits that need extra verification', () => {
    const s = seed();
    expect(M.setDailyLimit(s, { amount: 8000 })).toMatchObject({ ok: true, needsVerification: false });
    expect(M.setDailyLimit(s, { amount: 15000 })).toMatchObject({ ok: true, needsVerification: true });
    rejects(M.setDailyLimit, s, { amount: 100 });
    rejects(M.setBudget, s, { amount: 99999 });
    expect(M.setBudget(s, { amount: 1500 }).budget).toBe(1500);
  });

  it('freezes, and once blocked cannot be unfrozen', () => {
    const s = seed();
    expect(M.setCardFrozen(s, { frozen: true }).frozen).toBe(true);
    M.blockCard(s, {}, ctx());
    expect(s.card).toMatchObject({ blocked: true, frozen: true });
    rejects(M.setCardFrozen, s, { frozen: false });
    rejects(M.blockCard, s, {});
  });

  it('toggles known settings only', () => {
    const s = seed();
    expect(M.toggleSetting(s, { key: 'emailReceipts' }).value).toBe(true);
    rejects(M.toggleSetting, s, { key: 'nope' });
  });

  it('marks notifications read', () => {
    const s = seed();
    expect(M.markAllRead(s).count).toBe(2);
    expect(S.unreadCount(s)).toBe(0);
  });
});

describe('resetData', () => {
  it('restores money and history but keeps who is signed in', () => {
    const s = seed();
    M.createAccount(s, { name: 'Ama Owusu', phone: '0551234567' });
    M.completeOnboarding(s);
    M.sendMoney(s, { contactId: 'c-kofi', amount: 100 }, ctx());
    M.resetData(s, {}, ctx());
    expect(s.main.balance).toBe(4820);
    expect(s.tx).toHaveLength(22);
    expect(s.user.name).toBe('Ama Owusu');
    expect(s.session.onboarded).toBe(true);
  });
});
