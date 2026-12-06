/*
 * The starting state for a new install, and for "Reset demo data".
 * Every timestamp is relative to `now`, so the demo always looks current:
 * "today" transactions are today, goal deadlines are in the future.
 */
import { DAY } from '../lib/format.js';

export const SCHEMA_VERSION = 1;

export function createSeed(now) {
  const anchor = new Date(now);

  /**
   * A time `daysAgo` days back at hh:mm. If that would be in the future (the
   * app was opened before 8am, say), it is pulled back to just before now,
   * keeping the original order: a later clock time stays closer to now.
   */
  const at = (daysAgo, h, m) => {
    const d = new Date(anchor.getTime() - daysAgo * DAY);
    d.setHours(h, m, 0, 0);
    const latest = now - 60_000;
    if (d.getTime() <= latest) return d.getTime();
    return latest - (24 * 60 - (h * 60 + m)) * 1000;
  };
  const inDays = days => {
    const d = new Date(anchor.getTime() + days * DAY);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };

  const contacts = [
    { id: 'c-abena', name: 'Abena Boateng', ini: 'AB', color: '#3DAA78', handle: '@abena.b', via: 'Finlo user', fav: true },
    { id: 'c-kofi', name: 'Kofi Owusu', ini: 'KO', color: '#3B82C4', handle: '@kofi.owusu', via: 'Finlo user', fav: true },
    { id: 'c-efua', name: 'Efua Agyemang', ini: 'EA', color: '#E8A020', handle: '@efua.a', via: 'Finlo user', fav: true },
    { id: 'c-ama', name: 'Ama Kusi', ini: 'AK', color: '#E05A4B', handle: '+233 20 123 4567', via: 'MoMo', fav: true },
    { id: 'c-yaw', name: 'Yaw Mensah', ini: 'YM', color: '#9B59B6', handle: '+233 24 567 8901', via: 'MoMo', fav: true },
    { id: 'c-kwesi', name: 'Kwesi Boadu', ini: 'KB', color: '#F97316', handle: 'Ecobank ••••3412', via: 'Bank', fav: false }
  ];

  const tx = [
    { id: 's01', ico: '🛒', name: 'Shoprite Ghana', cat: 'Shopping', type: 'card', amt: -85, ts: at(0, 8, 12), bg: 'rgba(255,140,60,.1)' },
    { id: 's02', ico: '👤', name: 'Received from Abena', cat: 'Transfers', type: 'received', amt: 200, ts: at(0, 6, 30), bg: 'rgba(61,170,120,.1)', contactId: 'c-abena' },
    { id: 's03', ico: '⚡', name: 'ECG Prepaid', cat: 'Bills', type: 'bill', amt: -50, ts: at(1, 14, 15), bg: 'rgba(59,130,196,.1)', billerId: 'ecg', token: '9821-4412-0031' },
    { id: 's04', ico: '🍔', name: 'Papaye Fast Food', cat: 'Food', type: 'card', amt: -38, ts: at(1, 13, 0), bg: 'rgba(168,85,247,.1)' },
    { id: 's05', ico: '📱', name: 'MTN Data 5GB', cat: 'Bills', type: 'bill', amt: -25, ts: at(1, 11, 0), bg: 'rgba(232,160,32,.1)', billerId: 'mtn' },
    { id: 's06', ico: '💼', name: 'Salary deposit', cat: 'Income', type: 'received', amt: 3200, ts: at(2, 8, 0), bg: 'rgba(61,170,120,.1)' },
    { id: 's07', ico: '🎓', name: 'Auto-save: School fees', cat: 'Savings', type: 'savings', amt: -200, ts: at(2, 8, 1), bg: 'rgba(61,170,120,.1)', goalId: 'g-school' },
    { id: 's08', ico: '🛍️', name: 'Melcom Shopping', cat: 'Shopping', type: 'card', amt: -145, ts: at(2, 15, 0), bg: 'rgba(139,92,246,.1)' },
    { id: 's09', ico: '👤', name: 'Sent to Kofi Owusu', cat: 'Transfers', type: 'sent', amt: -300, ts: at(4, 10, 0), bg: 'rgba(59,130,196,.1)', contactId: 'c-kofi' },
    { id: 's10', ico: '📺', name: 'DStv Compact', cat: 'Bills', type: 'bill', amt: -90, ts: at(4, 12, 0), bg: 'rgba(232,160,32,.1)', billerId: 'dstv' },
    { id: 's11', ico: '🍕', name: 'Pizza Inn Accra', cat: 'Food', type: 'card', amt: -68, ts: at(6, 20, 45), bg: 'rgba(232,160,32,.1)' },
    { id: 's12', ico: '⛽', name: 'Shell Fuel Station', cat: 'Transport', type: 'card', amt: -55, ts: at(6, 7, 0), bg: 'rgba(59,130,196,.1)' },
    { id: 's13', ico: '🚕', name: 'Bolt ride', cat: 'Transport', type: 'card', amt: -42, ts: at(12, 18, 20), bg: 'rgba(59,130,196,.1)' },
    { id: 's14', ico: '🛒', name: 'Shoprite Ghana', cat: 'Shopping', type: 'card', amt: -210, ts: at(16, 11, 5), bg: 'rgba(255,140,60,.1)' },
    { id: 's15', ico: '💼', name: 'Salary deposit', cat: 'Income', type: 'received', amt: 3200, ts: at(19, 8, 0), bg: 'rgba(61,170,120,.1)' },
    { id: 's16', ico: '⚡', name: 'ECG Prepaid', cat: 'Bills', type: 'bill', amt: -65, ts: at(21, 16, 40), bg: 'rgba(59,130,196,.1)', billerId: 'ecg', token: '4410-2290-8812' },
    { id: 's17', ico: '🍗', name: 'KFC Osu', cat: 'Food', type: 'card', amt: -92, ts: at(26, 19, 30), bg: 'rgba(232,160,32,.1)' },
    { id: 's18', ico: '👤', name: 'Sent to Yaw Mensah', cat: 'Transfers', type: 'sent', amt: -450, ts: at(28, 9, 15), bg: 'rgba(155,89,182,.1)', contactId: 'c-yaw' },
    { id: 's19', ico: '🛍️', name: 'Melcom Shopping', cat: 'Shopping', type: 'card', amt: -320, ts: at(44, 14, 0), bg: 'rgba(139,92,246,.1)' },
    { id: 's20', ico: '💼', name: 'Salary deposit', cat: 'Income', type: 'received', amt: 3200, ts: at(61, 8, 0), bg: 'rgba(61,170,120,.1)' },
    { id: 's21', ico: '✈️', name: 'Africa World Airlines', cat: 'Transport', type: 'card', amt: -1200, ts: at(75, 10, 0), bg: 'rgba(59,130,196,.1)' },
    { id: 's22', ico: '🎓', name: 'University fees', cat: 'Bills', type: 'bill', amt: -800, ts: at(120, 9, 0), bg: 'rgba(232,160,32,.1)', billerId: 'school' }
  ];

  const goals = [
    { id: 'g-iphone', name: 'iPhone 16 Pro', ico: '📱', target: 1540, saved: 1200, due: inDays(40), autoAmt: 80, freq: 'weekly', color: '#3B82C4', paused: false },
    { id: 'g-school', name: "Sister's school fees", ico: '🎓', target: 2800, saved: 920, due: inDays(160), autoAmt: 200, freq: 'monthly', color: '#3DAA78', paused: false },
    { id: 'g-trip', name: 'Christmas trip', ico: '✈️', target: 800, saved: 520, due: inDays(17), autoAmt: 60, freq: 'weekly', color: '#E8A020', paused: false }
  ];

  const notifications = [
    { id: 'n1', ico: '💸', bg: 'rgba(61,170,120,.1)', title: 'Money received', body: "Abena Boateng sent you GHS 200.00. It's now in your Finlo wallet.", ts: at(0, 6, 30), read: false, link: { tx: 's02' } },
    { id: 'n2', ico: '🎯', bg: 'rgba(59,130,196,.1)', title: 'Goal milestone reached', body: "You're 78% of the way to your iPhone 16 Pro goal. GHS 340 to go!", ts: at(0, 6, 1), read: false, link: { goal: 'g-iphone' } },
    { id: 'n3', ico: '⚡', bg: 'rgba(59,130,196,.1)', title: 'Bill paid successfully', body: 'ECG Prepaid GHS 50.00 confirmed. Token: 9821-4412-0031.', ts: at(1, 14, 16), read: true, link: { tx: 's03' } },
    { id: 'n4', ico: '💼', bg: 'rgba(61,170,120,.1)', title: 'Salary received', body: 'GHS 3,200.00 from Acme Corp Ltd credited to your Finlo wallet.', ts: at(2, 8, 1), read: true, link: { tx: 's06' } },
    { id: 'n5', ico: '⏰', bg: 'rgba(232,160,32,.1)', title: 'Auto-save completed', body: "GHS 200 automatically saved to your \"Sister's school fees\" goal.", ts: at(2, 8, 1), read: true, link: { goal: 'g-school' } },
    { id: 'n6', ico: '🛡️', bg: 'rgba(224,90,75,.1)', title: 'New device sign in', body: "A new device logged in to your account. If this wasn't you, secure your account immediately.", ts: at(3, 15, 0), read: true, link: { toast: 'Contact support if this was not you' } },
    { id: 'n7', ico: '⭐', bg: 'rgba(232,160,32,.1)', title: 'Welcome to Finlo Gold!', body: "You've unlocked Gold membership. Enjoy 0% transfer fees and priority support.", ts: at(10, 10, 0), read: true, link: { toast: 'Gold: 0% fees and priority support' } }
  ];

  return {
    version: SCHEMA_VERSION,
    session: { onboarded: false },
    user: { name: 'Kwame Asante', first: 'Kwame', handle: '@kwame.a', initials: 'KA', phone: '+233 24 000 0001', email: '' },
    main: { balance: 4820, last4: '4821', dailyLimit: 5000, accountNo: '0023841291' },
    usd: { balance: 120.5 },
    card: { last4: '4821', exp: '12/27', frozen: false, blocked: false },
    budget: 2000,
    lastMonthSpend: 1020,
    settings: { biometrics: true, push: true, emailReceipts: false },
    contacts,
    tx,
    goals,
    locks: [],
    notifications,
    requests: []
  };
}
