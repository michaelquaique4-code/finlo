/*
 * Mutations: the only code that changes state.
 *
 * Each one has the signature (state, input, ctx) and returns a result:
 *   { ok: true, ...details }   state was changed
 *   { ok: false, error, field } nothing was changed, error is UI copy
 *
 * They validate everything first and only then write, so a failed call never
 * leaves state half-changed. ctx supplies time and ids, which keeps every
 * mutation deterministic under test:
 *   ctx.now   current time in ms
 *   ctx.id(p) a fresh id with prefix p
 *   ctx.rand  a function returning [0, 1)
 */
import { round2, parseAmount, ghs, cleanName, firstName, initials, handleFrom, normalizeGhPhone, isEmail, DAY } from '../lib/format.js';
import { LIMITS, biller, lockPlan, ADD_METHODS, FREQS, GOAL_PALETTE } from '../data/catalog.js';
import { dailyLimitLeft, goalById, goalRemaining, contactById, autoSaveAmount, lockSummary } from './selectors.js';
import { createSeed } from './seed.js';

const fail = (error, field) => ({ ok: false, error, field });

/** Parse and check an amount. Returns { amount } or a failure. */
export function checkAmount(raw, { min = 0.01, max = Infinity, label = 'an amount' } = {}) {
  const n = parseAmount(raw);
  if (raw === '' || raw == null || Number.isNaN(n)) return fail('Enter ' + label);
  if (n <= 0) return fail('Enter ' + label + ' above zero');
  if (n < min) return fail('The minimum is ' + ghs(min, min % 1 ? 2 : 0));
  if (n > max) return fail('The maximum is ' + ghs(max, 0));
  return { ok: true, amount: round2(n) };
}

function checkFunds(state, amount) {
  if (amount > state.main.balance) return fail('Not enough balance. You have ' + ghs(state.main.balance) + '.');
  return null;
}

function checkDailyLimit(state, amount, now) {
  const left = dailyLimitLeft(state, now);
  if (amount > left) {
    return fail(left > 0
      ? 'That is over your daily limit. You can spend ' + ghs(left) + ' more today.'
      : 'You have reached your daily limit of ' + ghs(state.main.dailyLimit, 0) + '. Raise it in Transaction limits.');
  }
  return null;
}

function pushTx(state, tx) {
  state.tx.push(tx);
  return tx;
}

function notify(state, ctx, n) {
  state.notifications.push({ id: ctx.id('n'), read: false, ts: ctx.now, ...n });
}

function debit(state, amount) {
  state.main.balance = round2(state.main.balance - amount);
}

function credit(state, amount) {
  state.main.balance = round2(state.main.balance + amount);
}

/* ---------- account ---------- */

export function createAccount(state, { name, phone, email }) {
  const n = cleanName(name);
  if (n.length < 2) return fail('Enter your full name', 'name');
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(n)) return fail('Use letters only in your name', 'name');
  const p = normalizeGhPhone(phone);
  if (!p) return fail('Enter a Ghana mobile number, like 024 000 0000', 'phone');
  const e = String(email ?? '').trim();
  if (e && !isEmail(e)) return fail('Check your email address, or leave it blank', 'email');
  state.user = { name: n, first: firstName(n), initials: initials(n), handle: handleFrom(n), phone: p, email: e };
  return { ok: true, user: state.user };
}

export function signIn(state, { phone }) {
  const p = normalizeGhPhone(phone);
  if (!p) return fail('Enter the Ghana mobile number you signed up with', 'phone');
  state.user.phone = p;
  return { ok: true };
}

export function completeOnboarding(state) {
  state.session.onboarded = true;
  return { ok: true };
}

export function signOut(state) {
  state.session.onboarded = false;
  return { ok: true };
}

/* ---------- money movement ---------- */

/**
 * Send money to a contact (or a new number). When offline the transfer is
 * debited and recorded straight away, marked pending, and goes out when the
 * device reconnects. That is the first sketch of the offline-first model.
 */
export function sendMoney(state, { contactId, recipient, amount, note, offline = false }, ctx) {
  const a = checkAmount(amount, { max: LIMITS.singleTransferMax });
  if (!a.ok) return a.error.startsWith('The maximum') ? fail('A single transfer can be up to ' + ghs(LIMITS.singleTransferMax, 0) + '.') : a;
  const contact = contactId ? contactById(state, contactId) : null;
  const name = contact ? contact.name : cleanName(recipient?.name);
  if (!name) return fail('Choose who to send to');
  const funds = checkFunds(state, a.amount);
  if (funds) return funds;
  const lim = checkDailyLimit(state, a.amount, ctx.now);
  if (lim) return lim;

  debit(state, a.amount);
  const tx = pushTx(state, {
    id: ctx.id('t'), ico: '👤', name: 'Sent to ' + name, cat: 'Transfers', type: 'sent',
    amt: -a.amount, ts: ctx.now, bg: 'rgba(59,130,196,.1)',
    ...(contact ? { contactId: contact.id } : { to: recipient?.handle || '' }),
    ...(note && String(note).trim() ? { note: String(note).trim().slice(0, 40) } : {}),
    ...(offline ? { pending: true } : {})
  });
  return { ok: true, tx, pending: offline };
}

/** Queued transfers went out: clear their pending flag. Returns how many were cleared. */
export function syncPending(state) {
  let count = 0;
  for (const t of state.tx) if (t.pending) { delete t.pending; count++; }
  return { ok: true, count };
}

export function payBill(state, { billerId, account, amount }, ctx) {
  const b = biller(billerId);
  if (!b) return fail('Choose a biller');
  const acct = String(account ?? '').replace(/\s/g, '');
  if (!acct) return fail('Enter your ' + b.acctLabel.toLowerCase(), 'account');
  if (!/^[A-Za-z0-9+-]{5,20}$/.test(acct)) return fail('Check the ' + b.acctLabel.toLowerCase() + '. It should be 5 to 20 letters or digits.', 'account');
  const a = checkAmount(amount, { label: 'a valid amount' });
  if (!a.ok) return { ...a, field: 'amount' };
  const funds = checkFunds(state, a.amount);
  if (funds) return funds;
  const lim = checkDailyLimit(state, a.amount, ctx.now);
  if (lim) return lim;

  debit(state, a.amount);
  const token = b.token ? Array.from({ length: 3 }, () => String(Math.floor(ctx.rand() * 10000)).padStart(4, '0')).join('-') : null;
  const tx = pushTx(state, {
    id: ctx.id('t'), ico: b.ico, name: b.name, cat: 'Bills', type: 'bill', amt: -a.amount, ts: ctx.now, bg: b.bg,
    billerId: b.id, account: '••••' + acct.slice(-4), ...(token ? { token } : {})
  });
  notify(state, ctx, {
    ico: b.ico, bg: b.bg, title: 'Bill paid successfully',
    body: b.name + ' ' + ghs(a.amount) + ' confirmed.' + (token ? ' Token: ' + token + '.' : ''),
    link: { tx: tx.id }
  });
  return { ok: true, tx, token };
}

export function addMoney(state, { method, amount }, ctx) {
  const m = ADD_METHODS[method];
  if (!m) return fail('Choose how to add money');
  const a = checkAmount(amount, { max: LIMITS.topUpMax, label: 'how much to add' });
  if (!a.ok) return a;
  credit(state, a.amount);
  const tx = pushTx(state, { id: ctx.id('t'), ico: m.ico, name: 'Added via ' + m.name, cat: 'Income', type: 'received', amt: a.amount, ts: ctx.now, bg: 'rgba(61,170,120,.1)' });
  notify(state, ctx, { ico: '💸', bg: 'rgba(61,170,120,.1)', title: 'Money added', body: ghs(a.amount) + ' added from ' + m.name + '.', link: { tx: tx.id } });
  return { ok: true, tx, method: m };
}

/* ---------- requests ---------- */

export function requestMoney(state, { contactId, amount, note }, ctx) {
  const c = contactById(state, contactId);
  if (!c) return fail('Choose who to request from');
  const a = checkAmount(amount, { max: LIMITS.singleTransferMax, label: 'an amount to request' });
  if (!a.ok) return a;
  const req = { id: ctx.id('r'), contactId: c.id, amount: a.amount, note: String(note ?? '').trim().slice(0, 40), ts: ctx.now, status: 'pending' };
  state.requests.push(req);
  return { ok: true, request: req, contact: c };
}

/**
 * Split a total evenly between n people, to the pesewa. Any leftover pesewas
 * go to the first share (yours), so the shares always add up to the total.
 */
export function splitEvenly(total, n) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const rem = cents - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? rem : 0)) / 100);
}

/** shares: [{ contactId, amount }] for the other people. Your own share is total minus theirs. */
export function splitBill(state, { total, shares }, ctx) {
  const t = checkAmount(total, { label: 'the total to split' });
  if (!t.ok) return { ...t, field: 'total' };
  const parsed = [];
  for (const s of shares) {
    if (s.amount === '' || s.amount == null) continue;
    const n = parseAmount(s.amount);
    if (Number.isNaN(n) || n < 0) return fail('Check each share. Use amounts like 50 or 12.50.');
    if (n > 0) parsed.push({ contactId: s.contactId, amount: round2(n) });
  }
  if (!parsed.length) return fail('Add an amount for at least one person');
  const theirs = round2(parsed.reduce((a, s) => a + s.amount, 0));
  if (theirs > t.amount) return fail('The shares add up to ' + ghs(theirs) + ', more than the ' + ghs(t.amount) + ' total.');
  for (const s of parsed) if (!contactById(state, s.contactId)) return fail('Choose who to split with');
  const created = parsed.map(s => {
    const req = { id: ctx.id('r'), contactId: s.contactId, amount: s.amount, note: 'Split bill', ts: ctx.now, status: 'pending' };
    state.requests.push(req);
    return req;
  });
  return { ok: true, requests: created, yourShare: round2(t.amount - theirs) };
}

/* ---------- goals ---------- */

export function createGoal(state, { name, ico, target, due, freq }, ctx) {
  const n = cleanName(name);
  if (!n) return fail('Give your goal a name', 'name');
  const a = checkAmount(target, { label: 'a target amount', max: 1_000_000 });
  if (!a.ok) return { ...a, field: 'target' };
  const f = FREQS[freq] ? freq : 'weekly';
  let dueTs = null;
  if (due) {
    dueTs = typeof due === 'number' ? due : new Date(due + 'T00:00:00').getTime();
    if (Number.isNaN(dueTs)) return fail('Check the target date', 'due');
    if (dueTs <= ctx.now) return fail('Pick a target date in the future', 'due');
  }
  const color = GOAL_PALETTE[state.goals.length % GOAL_PALETTE.length];
  const goal = {
    id: ctx.id('g'), name: n.slice(0, 40), ico: ico || '🎯', target: a.amount, saved: 0, due: dueTs,
    autoAmt: autoSaveAmount({ target: a.amount, saved: 0, freq: f, due: dueTs }, ctx.now), freq: f, color, paused: false
  };
  state.goals.push(goal);
  return { ok: true, goal };
}

export function topUpGoal(state, { goalId, amount }, ctx) {
  const g = goalById(state, goalId);
  if (!g) return fail('That goal no longer exists');
  const remaining = goalRemaining(g);
  if (remaining <= 0) return fail(g.name + ' is already fully funded');
  const a = checkAmount(amount, { label: 'how much to add' });
  if (!a.ok) return a;
  if (a.amount > remaining) return fail('Only ' + ghs(remaining) + ' left to reach this goal. Top up that much or less.');
  const funds = checkFunds(state, a.amount);
  if (funds) return funds;

  debit(state, a.amount);
  g.saved = round2(g.saved + a.amount);
  const tx = pushTx(state, { id: ctx.id('t'), ico: g.ico, name: 'Top-up: ' + g.name, cat: 'Savings', type: 'savings', amt: -a.amount, ts: ctx.now, bg: 'rgba(61,170,120,.1)', goalId: g.id });
  return { ok: true, tx, goal: g, amount: a.amount, undo: { kind: 'topUp', txId: tx.id, goalId: g.id, amount: a.amount } };
}

/** Move everything saved in a goal back to the wallet. */
export function withdrawGoal(state, { goalId }, ctx) {
  const g = goalById(state, goalId);
  if (!g) return fail('That goal no longer exists');
  if (g.saved <= 0) return fail('There is nothing saved in ' + g.name + ' yet');
  const amount = g.saved;
  credit(state, amount);
  g.saved = 0;
  const tx = pushTx(state, { id: ctx.id('t'), ico: '↩️', name: 'From goal: ' + g.name, cat: 'Savings', type: 'savings', amt: amount, ts: ctx.now, bg: 'rgba(61,170,120,.1)', goalId: g.id });
  return { ok: true, tx, goal: g, amount, undo: { kind: 'withdraw', txId: tx.id, goalId: g.id, amount } };
}

/**
 * Reverse a top-up or withdrawal using the receipt it returned. It removes that
 * exact transaction, never "the last one", so it stays correct even if other
 * activity happened in between.
 */
export function undoGoalMove(state, receipt) {
  const g = goalById(state, receipt.goalId);
  const i = state.tx.findIndex(t => t.id === receipt.txId);
  if (!g || i < 0) return fail('That can no longer be undone');
  const sign = receipt.kind === 'topUp' ? 1 : -1;
  if (sign < 0 && receipt.amount > state.main.balance) return fail('Not enough balance to put that back');
  state.tx.splice(i, 1);
  state.main.balance = round2(state.main.balance + sign * receipt.amount);
  g.saved = round2(Math.max(0, g.saved - sign * receipt.amount));
  return { ok: true };
}

export function setGoalPaused(state, { goalId, paused }) {
  const g = goalById(state, goalId);
  if (!g) return fail('That goal no longer exists');
  g.paused = !!paused;
  return { ok: true, goal: g };
}

/* ---------- locked savings ---------- */

export function startLock(state, { amount, days }, ctx) {
  const plan = lockPlan(days);
  if (!plan) return fail('Choose a lock period');
  const a = checkAmount(amount, { min: LIMITS.lockMin, label: 'an amount to lock' });
  if (!a.ok) return a.error.startsWith('The minimum') ? fail('Minimum lock amount is ' + ghs(LIMITS.lockMin, 0)) : a;
  const funds = checkFunds(state, a.amount);
  if (funds) return funds;

  debit(state, a.amount);
  const lock = { id: ctx.id('l'), amount: a.amount, days: plan.days, rate: plan.rate, ts: ctx.now };
  state.locks.push(lock);
  const tx = pushTx(state, { id: ctx.id('t'), ico: '🔒', name: plan.days + '-day locked savings', cat: 'Savings', type: 'savings', amt: -a.amount, ts: ctx.now, bg: 'rgba(61,170,120,.1)', lockId: lock.id });
  return { ok: true, lock, tx, ...lockSummary(lock) };
}

/** Pay out locks whose term has ended: principal plus interest back to the wallet. */
export function matureLocks(state, _input, ctx) {
  const due = state.locks.filter(l => l.ts + l.days * DAY <= ctx.now);
  if (!due.length) return { ok: true, count: 0 };
  for (const l of due) {
    const { total } = lockSummary(l);
    credit(state, total);
    pushTx(state, { id: ctx.id('t'), ico: '🔓', name: l.days + '-day lock matured', cat: 'Savings', type: 'savings', amt: total, ts: ctx.now, bg: 'rgba(61,170,120,.1)', lockId: l.id });
    notify(state, ctx, { ico: '🔓', bg: 'rgba(61,170,120,.1)', title: 'Locked savings matured', body: ghs(total) + ' is back in your wallet, including ' + ghs(total - l.amount) + ' interest.', link: { screen: 'save' } });
  }
  state.locks = state.locks.filter(l => !due.includes(l));
  return { ok: true, count: due.length };
}

/* ---------- limits, budget, settings ---------- */

export function setBudget(state, { amount }) {
  const n = Math.round(Number(amount));
  if (!Number.isFinite(n) || n < LIMITS.budgetMin || n > LIMITS.budgetMax) return fail('Choose a budget between ' + ghs(LIMITS.budgetMin, 0) + ' and ' + ghs(LIMITS.budgetMax, 0));
  state.budget = n;
  return { ok: true, budget: n };
}

export function setDailyLimit(state, { amount }) {
  const n = Math.round(Number(amount));
  if (!Number.isFinite(n) || n < LIMITS.dailyLimitMin || n > LIMITS.dailyLimitMax) return fail('Choose a limit between ' + ghs(LIMITS.dailyLimitMin, 0) + ' and ' + ghs(LIMITS.dailyLimitMax, 0));
  state.main.dailyLimit = n;
  return { ok: true, limit: n, needsVerification: n > LIMITS.verificationAbove };
}

export function toggleSetting(state, { key }) {
  if (!(key in state.settings)) return fail('Unknown setting');
  state.settings[key] = !state.settings[key];
  return { ok: true, value: state.settings[key] };
}

export function setCardFrozen(state, { frozen }) {
  if (state.card.blocked) return fail('This card is blocked. Your replacement is on its way.');
  state.card.frozen = !!frozen;
  return { ok: true, frozen: state.card.frozen };
}

export function blockCard(state, _input, ctx) {
  if (state.card.blocked) return fail('This card is already blocked');
  state.card.blocked = true;
  state.card.frozen = true;
  notify(state, ctx, { ico: '🚫', bg: 'rgba(224,90,75,.1)', title: 'Card blocked', body: 'Card ending ' + state.card.last4 + ' is blocked. A replacement arrives in 3 to 5 working days.', link: { screen: 'card' } });
  return { ok: true };
}

/* ---------- notifications ---------- */

export function markAllRead(state) {
  let count = 0;
  for (const n of state.notifications) if (!n.read) { n.read = true; count++; }
  return { ok: true, count };
}

export function markRead(state, { id }) {
  const n = state.notifications.find(x => x.id === id);
  if (!n) return fail('Notification not found');
  n.read = true;
  return { ok: true, notification: n };
}

/* ---------- demo ---------- */

/** Put money, goals and history back to the seed, keeping who is signed in. */
export function resetData(state, _input, ctx) {
  const fresh = createSeed(ctx.now);
  const keep = { session: state.session, user: state.user };
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh, keep);
  return { ok: true };
}
