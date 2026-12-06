/*
 * Static reference data: things that come from Finlo or its partners, not from
 * the person using the app. In production most of this would be served by the
 * backend (rates especially), but none of it is user state, so it never goes
 * into the store or into storage.
 */

export const LIMITS = {
  singleTransferMax: 2000,
  monthlyLimit: 50000,
  atmDaily: 1000,
  dailyLimitMin: 500,
  dailyLimitMax: 20000,
  verificationAbove: 10000,
  budgetMin: 200,
  budgetMax: 5000,
  lockMin: 50,
  topUpMax: 50000
};

export const BILLERS = [
  { id: 'ecg', name: 'ECG Prepaid', short: 'ECG Prepaid', ico: '⚡', type: 'Electricity', bg: 'rgba(59,130,196,.1)', acctLabel: 'Meter number', token: true },
  { id: 'gwcl', name: 'Ghana Water', short: 'Ghana Water', ico: '💧', type: 'Water', bg: 'rgba(59,130,196,.1)', acctLabel: 'Customer account number' },
  { id: 'dstv', name: 'DStv', short: 'DStv', ico: '📺', type: 'TV Subscription', bg: 'rgba(232,160,32,.1)', acctLabel: 'Smartcard number' },
  { id: 'mtn', name: 'MTN Ghana', short: 'MTN', ico: '📱', type: 'Airtime and Data', bg: 'rgba(232,160,32,.1)', acctLabel: 'Phone number' },
  { id: 'airteltigo', name: 'AirtelTigo', short: 'AirtelTigo', ico: '📡', type: 'Airtime and Data', bg: 'rgba(224,90,75,.1)', acctLabel: 'Phone number' },
  { id: 'telecel', name: 'Telecel Ghana', short: 'Telecel', ico: '📶', type: 'Airtime and Data', bg: 'rgba(139,92,246,.1)', acctLabel: 'Phone number' },
  { id: 'internet', name: 'Internet', short: 'Internet', ico: '🌐', type: 'Broadband', bg: 'rgba(59,130,196,.1)', acctLabel: 'Account number' },
  { id: 'insurance', name: 'Insurance', short: 'Insurance', ico: '🏥', type: 'Health cover', bg: 'rgba(61,170,120,.1)', acctLabel: 'Policy number' },
  { id: 'school', name: 'School fees', short: 'School fees', ico: '🎓', type: 'Education', bg: 'rgba(232,160,32,.1)', acctLabel: 'Student ID' }
];

/**
 * rate: units of this currency for 1 GHS. These are the bundled fallback,
 * used until live rates arrive (see data/rates.js) or when they cannot.
 */
export const CURRENCIES = [
  { code: 'GHS', flag: '🇬🇭', name: 'Ghanaian Cedi', rate: 1, sym: 'GHS ' },
  { code: 'USD', flag: '🇺🇸', name: 'US Dollar', rate: 0.0835, sym: '$' },
  { code: 'GBP', flag: '🇬🇧', name: 'British Pound', rate: 0.0658, sym: '£' },
  { code: 'EUR', flag: '🇪🇺', name: 'Euro', rate: 0.0768, sym: '€' },
  { code: 'NGN', flag: '🇳🇬', name: 'Nigerian Naira', rate: 126.4, sym: '₦' },
  { code: 'CAD', flag: '🇨🇦', name: 'Canadian Dollar', rate: 0.114, sym: 'CA$' },
  { code: 'ZAR', flag: '🇿🇦', name: 'South African Rand', rate: 1.52, sym: 'R' }
];

/** The rate cards on the forex screen show these, in this order. */
export const FX_FEATURED = ['USD', 'GBP', 'EUR', 'NGN', 'CAD'];

export const LOCK_PLANS = [
  { days: 30, rate: 8, name: '30-Day Lock', ico: '🔒', bg: 'rgba(61,170,120,.1)', desc: 'Lock funds for 30 days and earn guaranteed interest. No risk, no stress.' },
  { days: 90, rate: 12, name: '90-Day Lock', ico: '📅', bg: 'rgba(59,130,196,.1)', desc: 'Three months, higher return. Great for medium-term plans.' },
  { days: 180, rate: 15, name: '180-Day Lock', ico: '💎', bg: 'rgba(232,160,32,.1)', desc: 'Best rate for serious savers. Lock and forget for 6 months.' }
];

export const ADD_METHODS = {
  momo: { id: 'momo', name: 'MTN MoMo', ico: '📱' },
  bank: { id: 'bank', name: 'bank transfer', ico: '🏦' },
  card: { id: 'card', name: 'card', ico: '💳' }
};

/** Auto-save frequencies. periodDays drives the per-period amount. */
export const FREQS = {
  daily: { id: 'daily', label: 'Daily', unit: 'day', periodDays: 1, fallbackPeriods: 60 },
  weekly: { id: 'weekly', label: 'Weekly', unit: 'week', periodDays: 7, fallbackPeriods: 12 },
  monthly: { id: 'monthly', label: 'Monthly', unit: 'month', periodDays: 30, fallbackPeriods: 6 },
  manual: { id: 'manual', label: 'Manual', unit: null, periodDays: 0, fallbackPeriods: 0 }
};

export const GOAL_PALETTE = ['#3B82C4', '#3DAA78', '#E8A020', '#8B5CF6', '#E05A4B'];

export const CAT_COLOR = { Food: '#E8A020', Shopping: '#8B5CF6', Bills: '#3DAA78', Transport: '#3B82C4', Transfers: '#E05A4B', Savings: '#6E8778', Income: '#3DAA78', Other: '#6E8778' };
export const CAT_ICO = { Food: '🍔', Shopping: '🛍️', Bills: '⚡', Transport: '🚌', Transfers: '👤', Savings: '🎯', Income: '💼', Other: '📦' };

export function biller(id) {
  return BILLERS.find(b => b.id === id) || null;
}

export function currency(code) {
  return CURRENCIES.find(c => c.code === code) || null;
}

export function lockPlan(days) {
  return LOCK_PLANS.find(p => p.days === Number(days)) || null;
}
