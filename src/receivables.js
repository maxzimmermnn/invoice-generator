import { round2 } from './utils.js';

export const PAYMENT_STATUSES = ['open', 'paid', 'void'];

export const AGING_BUCKETS = [
  { id: '1-30', min: 1, max: 30 },
  { id: '31-60', min: 31, max: 60 },
  { id: '61+', min: 61, max: Infinity },
];

export const DEFAULT_DUE_DAYS = 14;

const DAY_MS = 86400000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TRIM_ORDER = { draft: 0, paid: 1, void: 1, unknown: 2 };

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function isoToUTCNoon(iso) {
  if (typeof iso !== 'string') return null;
  const m = iso.match(ISO_DATE);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d, 12));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function isValidISODate(iso) {
  return isoToUTCNoon(iso) !== null;
}

function utcNoonToISO(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function addDays(iso, days) {
  const d = isoToUTCNoon(iso);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + days);
  return utcNoonToISO(d);
}

export function daysBetween(fromIso, toIso) {
  const a = isoToUTCNoon(fromIso);
  const b = isoToUTCNoon(toIso);
  if (!a || !b) return null;
  return Math.round((b - a) / DAY_MS);
}

function tsToISO(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n)) return '';
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normalizeDueDays(dueDays) {
  const n = Number(dueDays);
  return dueDays !== null && dueDays !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n) : DEFAULT_DUE_DAYS;
}

export function snapshotInvoiceDate(snap) {
  if (isValidISODate(snap?.date)) return snap.date;
  if (isValidISODate(snap?.form?.date)) return snap.form.date;
  return tsToISO(snap?.ts);
}

function buyerKey(name) {
  return (name === undefined || name === null ? '' : String(name)).trim().replace(/\s+/g, ' ').toLowerCase();
}

function compareNumbers(a, b) {
  const x = a === undefined || a === null ? '' : String(a);
  const y = b === undefined || b === null ? '' : String(b);
  return x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
}

function compareDateAsc(a, b) {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a < b ? -1 : 1;
}

export function snapshotKey(snap) {
  return `${snap?.ts}:${snap?.number ?? ''}`;
}

export function isExportedSnapshot(snap) {
  if (!isObject(snap)) return false;
  if (snap.status === 'draft') return false;
  if (snap.status === 'exported') return true;
  return !snap.imported;
}

export function sanitizePayment(raw, snap) {
  if (snap !== undefined && !isExportedSnapshot(snap)) return null;
  if (!isObject(raw) || !PAYMENT_STATUSES.includes(raw.status)) return null;
  const out = { ...raw };
  if (raw.status !== 'paid' || !isValidISODate(raw.paidAt)) delete out.paidAt;
  if (raw.status !== 'void' || !isValidISODate(raw.voidedAt)) delete out.voidedAt;
  return out;
}

export function snapshotDue(snap, { dueDays } = {}) {
  const due = snap?.form?.due;
  if (isValidISODate(due)) return { due, estimated: false };
  const date = snapshotInvoiceDate(snap);
  if (!date) return { due: '', estimated: true };
  return { due: addDays(date, normalizeDueDays(dueDays)), estimated: true };
}

export function paymentState(snap, today, { dueDays } = {}) {
  const { due, estimated } = snapshotDue(snap, { dueDays });
  const total = Number(snap?.total);
  const out = {
    kind: 'unknown',
    due,
    dueEstimated: estimated,
    daysUntilDue: null,
    daysOverdue: null,
    amount: Number.isFinite(total) ? round2(total) : 0,
    currency: (typeof snap?.currency === 'string' && snap.currency) || 'EUR',
    payment: null,
  };
  if (!isExportedSnapshot(snap)) {
    out.kind = 'draft';
    return out;
  }
  const payment = sanitizePayment(snap.payment, snap);
  out.payment = payment;
  if (!payment) return out;
  if (payment.status !== 'open') {
    out.kind = payment.status;
    return out;
  }
  const diff = daysBetween(today, due);
  if (diff !== null && diff < 0) {
    out.kind = 'overdue';
    out.daysOverdue = -diff;
  } else {
    out.kind = 'open';
    out.daysUntilDue = diff;
  }
  return out;
}

function sortOpen(a, b) {
  return compareDateAsc(a.state.due, b.state.due) || compareNumbers(a.snap.number, b.snap.number);
}

function sortByDateDesc(field) {
  return (a, b) => {
    const x = a.state.payment?.[field] || '';
    const y = b.state.payment?.[field] || '';
    if (x !== y) {
      if (!x) return 1;
      if (!y) return -1;
      return x < y ? 1 : -1;
    }
    return (Number(b.snap.ts) || 0) - (Number(a.snap.ts) || 0);
  };
}

function emptyCurrency(currency) {
  return {
    currency,
    openCount: 0,
    openSum: 0,
    overdueCount: 0,
    overdueSum: 0,
    oldestOverdueDays: null,
    buckets: AGING_BUCKETS.map(b => ({ id: b.id, count: 0, sum: 0 })),
  };
}

export function computeReceivables(history, today, { dueDays } = {}) {
  const rows = { open: [], overdue: [], paid: [], void: [] };
  const byCurrency = new Map();
  let unknownCount = 0;
  for (const snap of Array.isArray(history) ? history : []) {
    const state = paymentState(snap, today, { dueDays });
    if (state.kind === 'draft') continue;
    if (state.kind === 'unknown') { unknownCount++; continue; }
    const row = { key: snapshotKey(snap), snap, state };
    if (state.kind === 'paid') { rows.paid.push(row); continue; }
    if (state.kind === 'void') { rows.void.push(row); continue; }
    rows.open.push(row);
    let cur = byCurrency.get(state.currency);
    if (!cur) {
      cur = emptyCurrency(state.currency);
      byCurrency.set(state.currency, cur);
    }
    cur.openCount++;
    cur.openSum = round2(cur.openSum + state.amount);
    if (state.kind !== 'overdue') continue;
    rows.overdue.push(row);
    cur.overdueCount++;
    cur.overdueSum = round2(cur.overdueSum + state.amount);
    cur.oldestOverdueDays = Math.max(cur.oldestOverdueDays ?? 0, state.daysOverdue);
    const idx = AGING_BUCKETS.findIndex(b => state.daysOverdue >= b.min && state.daysOverdue <= b.max);
    if (idx >= 0) {
      cur.buckets[idx].count++;
      cur.buckets[idx].sum = round2(cur.buckets[idx].sum + state.amount);
    }
  }
  rows.open.sort(sortOpen);
  rows.overdue.sort(sortOpen);
  rows.paid.sort(sortByDateDesc('paidAt'));
  rows.void.sort(sortByDateDesc('voidedAt'));
  const currencies = [...byCurrency.values()].sort((a, b) =>
    (b.openSum - a.openSum) || (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0));
  return { currencies, rows, unknownCount };
}

export function buyerReceivables(history, buyerName, today, { dueDays } = {}) {
  const out = { open: 0, overdue: 0 };
  const wanted = buyerKey(buyerName);
  if (!wanted) return out;
  for (const snap of Array.isArray(history) ? history : []) {
    if (buyerKey(snap?.buyerName ?? snap?.form?.buyer?.name) !== wanted) continue;
    const { kind } = paymentState(snap, today, { dueDays });
    if (kind === 'open' || kind === 'overdue') out.open++;
    if (kind === 'overdue') out.overdue++;
  }
  return out;
}

export function unknownEntries(history) {
  return (Array.isArray(history) ? history : [])
    .filter(snap => isExportedSnapshot(snap) && !sanitizePayment(snap.payment, snap));
}

function legacyPaidAt(snap, today) {
  const date = snapshotInvoiceDate(snap);
  const due = isValidISODate(snap?.form?.due) ? snap.form.due : date;
  let paidAt = due;
  if (date && paidAt < date) paidAt = date;
  if (isValidISODate(today) && (!paidAt || paidAt > today)) paidAt = today;
  return paidAt;
}

export function legacyPayments(entries, { cutoff, paidKeys, today, dueDays } = {}) {
  const paidSet = paidKeys === undefined || paidKeys === null ? null : new Set(paidKeys);
  const useCutoff = isValidISODate(cutoff);
  const out = [];
  for (const snap of Array.isArray(entries) ? entries : []) {
    if (!isExportedSnapshot(snap)) continue;
    const key = snapshotKey(snap);
    const date = snapshotInvoiceDate(snap);
    const paid = paidSet ? paidSet.has(key) : useCutoff && !!date && date < cutoff;
    if (!paid) {
      out.push({ key, payment: { status: 'open' } });
      continue;
    }
    const paidAt = legacyPaidAt(snap, today);
    out.push({ key, payment: paidAt ? { status: 'paid', paidAt } : { status: 'paid' } });
  }
  return out;
}

export function trimHistory(list, limit, today) {
  if (!Array.isArray(list)) return [];
  const max = Number(limit);
  if (!Number.isFinite(max) || list.length <= max) return list.slice();
  const excess = list.length - Math.max(0, Math.floor(max));
  const candidates = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const rank = TRIM_ORDER[paymentState(list[i], today).kind];
    if (rank !== undefined) candidates.push({ i, rank });
  }
  candidates.sort((a, b) => (a.rank - b.rank) || (b.i - a.i));
  const drop = new Set(candidates.slice(0, excess).map(c => c.i));
  return list.filter((_, i) => !drop.has(i));
}
