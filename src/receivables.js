export const PAYMENT_STATUSES = ['open', 'paid', 'void'];

export const AGING_BUCKETS = [
  { id: '1-30', min: 1, max: 30 },
  { id: '31-60', min: 31, max: 60 },
  { id: '61+', min: 61, max: Infinity },
];

export function sanitizePayment(raw, snap) {
  return null;
}

export function snapshotKey(snap) {
  return `${snap?.ts}:${snap?.number ?? ''}`;
}

export function isExportedSnapshot(snap) {
  return false;
}

export function snapshotDue(snap, { dueDays } = {}) {
  return { due: '', estimated: false };
}

export function paymentState(snap, today, { dueDays } = {}) {
  return { kind: 'unknown', due: '', dueEstimated: false, daysUntilDue: null, daysOverdue: null, amount: 0, currency: '' };
}

export function computeReceivables(history, today, { dueDays } = {}) {
  return { currencies: [], rows: { open: [], overdue: [], paid: [], void: [] }, unknownCount: 0 };
}

export function buyerReceivables(history, buyerName, today, { dueDays } = {}) {
  return { open: 0, overdue: 0 };
}

export function unknownEntries(history) {
  return [];
}

export function legacyPayments(entries, { cutoff, paidKeys, today, dueDays } = {}) {
  return [];
}

export function trimHistory(list, limit, today) {
  return Array.isArray(list) ? list.slice(0, limit) : [];
}
