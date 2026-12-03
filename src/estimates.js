import { isFiniteNum, isPlainObject, parseInvoiceDate, parseMoney, todayLocalISO } from './helpers.js';
import { t } from './i18n.js';
import { itemAmount } from './items.js';
import { recordNumber, suggestNextNumber } from './numbering.js';
import { ESTIMATE_VALID_DAYS_KEY, ESTIMATES_KEY, state } from './state.js';
import { store } from './storage.js';
import { toast } from './toast.js';
import { computeTotals } from './totals.js';
import { round2 } from './utils.js';

export const ESTIMATE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'invoiced'];
export const MANUAL_ESTIMATE_STATUSES = ['draft', 'sent', 'accepted', 'declined'];
export const ESTIMATE_VALID_DAY_OPTIONS = [14, 30, 60, 90];
export const DEFAULT_ESTIMATE_VALID_DAYS = 30;
export const EXPIRING_SOON_DAYS = 7;

const DEPOSIT_TYPES = ['none', 'percent', 'amount'];
const TAX_MODES = ['S', 'AE', 'Z', 'E', 'O'];
const OPEN_STATUSES = ['draft', 'sent'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

const subscribers = new Set();

const str = (v) => typeof v === 'string' ? v : isFiniteNum(v) ? String(v) : '';
const isISODate = (v) => typeof v === 'string' && ISO_DATE.test(v);

const toFiniteNumber = (v) => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return isFiniteNum(n) ? n : null;
};

function addDays(iso, days) {
  const d = parseInvoiceDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return todayLocalISO(d);
}

function daysBetween(fromISO, toISO) {
  const a = parseInvoiceDate(fromISO).getTime();
  const b = parseInvoiceDate(toISO).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / DAY_MS);
}

function sanitizeBuyer(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' || isFiniteNum(v)) out[k] = String(v);
  }
  return out;
}

function sanitizeItem(raw) {
  if (!isPlainObject(raw)) return null;
  const vat = toFiniteNumber(raw.vat);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    desc: str(raw.desc),
    qty: itemAmount(raw.qty, 1),
    unit: str(raw.unit) || 'C62',
    price: itemAmount(raw.price, 0),
    vat: vat === null ? 20 : vat,
    optional: raw.optional === true,
  };
}

function sanitizeDeposit(raw) {
  const d = isPlainObject(raw) ? raw : {};
  const type = DEPOSIT_TYPES.includes(d.type) ? d.type : 'none';
  const value = toFiniteNumber(d.value);
  return { type, value: value === null || value < 0 ? 0 : value };
}

function sanitizeInvoiceLinks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isPlainObject)
    .map(l => ({ number: str(l.number).trim(), date: str(l.date), ts: toFiniteNumber(l.ts) ?? 0 }))
    .filter(l => l.number);
}

export function sanitizeEstimate(raw) {
  if (!isPlainObject(raw)) return null;
  const texts = isPlainObject(raw.texts) ? raw.texts : {};
  const date = str(raw.date);
  const updated = toFiniteNumber(raw.updatedTs);
  const dateTs = parseInvoiceDate(date).getTime();
  const createdTs = toFiniteNumber(raw.createdTs) ?? updated ?? (Number.isFinite(dateTs) ? dateTs : 0);
  const paymentDays = toFiniteNumber(raw.paymentDays);
  const terms = str(raw.terms);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    v: 1,
    number: str(raw.number).trim(),
    status: ESTIMATE_STATUSES.includes(raw.status) ? raw.status : 'draft',
    createdTs,
    updatedTs: updated ?? createdTs,
    date,
    validUntil: str(raw.validUntil),
    paymentDays: paymentDays === null || paymentDays < 0 ? 14 : Math.round(paymentDays),
    buyerId: str(raw.buyerId),
    buyer: sanitizeBuyer(raw.buyer),
    items: Array.isArray(raw.items) ? raw.items.map(sanitizeItem).filter(Boolean) : [],
    deposit: sanitizeDeposit(raw.deposit),
    currency: str(raw.currency) || 'EUR',
    mode: TAX_MODES.includes(raw.mode) ? raw.mode : 'S',
    project: str(raw.project),
    category: str(raw.category),
    delivery: str(raw.delivery),
    deliveryEnd: str(raw.deliveryEnd),
    invoiceLang: str(raw.invoiceLang),
    font: str(raw.font),
    layout: str(raw.layout),
    texts: { intro: str(texts.intro), closing: str(texts.closing), usageRights: str(texts.usageRights) },
    terms,
    attachTerms: typeof raw.attachTerms === 'boolean' ? raw.attachTerms : terms.trim() !== '',
    acceptanceBlock: typeof raw.acceptanceBlock === 'boolean' ? raw.acceptanceBlock : true,
    note: str(raw.note),
    invoices: sanitizeInvoiceLinks(raw.invoices),
  };
}

export function sanitizeEstimates(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.map(sanitizeEstimate).filter(e => e && !seen.has(e.id) && seen.add(e.id));
}

const byCreatedDesc = (a, b) => b.createdTs - a.createdTs;

function readStoredEstimates() {
  try {
    const v = store.get(ESTIMATES_KEY);
    const parsed = v ? JSON.parse(v) : [];
    const list = sanitizeEstimates(parsed);
    const missingIds = Array.isArray(parsed) && parsed.some(e => isPlainObject(e) && !(typeof e.id === 'string' && e.id));
    return { list: list.sort(byCreatedDesc), missingIds };
  } catch (e) {
    console.warn('[erechnung] Failed to load estimates:', e?.message || e);
    return { list: [], missingIds: false };
  }
}

function writeEstimates(list) {
  const sorted = [...list].sort(byCreatedDesc);
  const ok = store.set(ESTIMATES_KEY, JSON.stringify(sorted));
  if (ok) state.estimates = sorted;
  else toast(t('msg_save_failed'), 'err');
  return ok;
}

function notify() {
  for (const fn of subscribers) {
    try { fn(state.estimates); } catch (e) { console.error(e); }
  }
}

function loadValidDays() {
  const n = Number(store.get(ESTIMATE_VALID_DAYS_KEY));
  state.estimateValidDays = ESTIMATE_VALID_DAY_OPTIONS.includes(n) ? n : DEFAULT_ESTIMATE_VALID_DAYS;
}

export async function loadEstimates() {
  const { list, missingIds } = readStoredEstimates();
  state.estimates = list;
  if (missingIds) writeEstimates(list);
  loadValidDays();
}

export function replaceEstimates(list) {
  return writeEstimates(sanitizeEstimates(list));
}

export async function reloadEstimates() {
  await loadEstimates();
  notify();
}

export function listEstimates() {
  return [...state.estimates].sort(byCreatedDesc);
}

export function getEstimate(id) {
  return state.estimates.find(e => e.id === id) || null;
}

async function updateStored(id, change) {
  const { list } = readStoredEstimates();
  const idx = list.findIndex(e => e.id === id);
  if (idx < 0) return null;
  const next = sanitizeEstimate({ ...list[idx], ...change(list[idx]), id, updatedTs: Date.now() });
  list[idx] = next;
  if (!writeEstimates(list)) return null;
  notify();
  return next;
}

export async function newEstimateDraft(defaults = {}) {
  const d = isPlainObject(defaults) ? defaults : {};
  const date = isISODate(d.date) ? d.date : todayLocalISO();
  const draft = {
    id: crypto.randomUUID(),
    number: await suggestNextNumber('estimate'),
    status: 'draft',
    createdTs: 0,
    updatedTs: 0,
    date,
    validUntil: addDays(date, state.estimateValidDays),
    paymentDays: state.dueDays,
    deposit: { type: 'none', value: 0 },
    acceptanceBlock: true,
    invoices: [],
    ...d,
    texts: { intro: '', closing: '', usageRights: '', ...(isPlainObject(d.texts) ? d.texts : {}) },
  };
  if (typeof d.attachTerms !== 'boolean') draft.attachTerms = typeof draft.terms === 'string' && draft.terms.trim() !== '';
  return sanitizeEstimate(draft);
}

export async function saveEstimate(estimate) {
  const clean = sanitizeEstimate(estimate);
  if (!clean) return null;
  const now = Date.now();
  const { list } = readStoredEstimates();
  const idx = list.findIndex(e => e.id === clean.id);
  if (idx < 0) {
    if (!clean.number || list.some(e => e.number === clean.number)) clean.number = await suggestNextNumber('estimate');
    clean.createdTs = now;
    clean.updatedTs = now;
    list.push(clean);
    if (!writeEstimates(list)) return null;
    await recordNumber(clean.number, 'estimate');
  } else {
    const stored = list[idx];
    clean.createdTs = stored.createdTs;
    clean.updatedTs = now;
    clean.invoices = stored.invoices;
    list[idx] = clean;
    if (!writeEstimates(list)) return null;
    await recordNumber(clean.number, 'estimate');
  }
  notify();
  return clean;
}

export async function deleteEstimate(id) {
  const { list } = readStoredEstimates();
  const idx = list.findIndex(e => e.id === id);
  if (idx < 0) return null;
  const [removed] = list.splice(idx, 1);
  if (!writeEstimates(list)) return null;
  notify();
  return removed;
}

export async function restoreEstimate(estimate) {
  const clean = sanitizeEstimate(estimate);
  if (!clean) return null;
  const { list } = readStoredEstimates();
  const idx = list.findIndex(e => e.id === clean.id);
  if (idx >= 0) list[idx] = clean;
  else list.push(clean);
  if (!writeEstimates(list)) return null;
  notify();
  return clean;
}

export async function duplicateEstimate(id) {
  const { list } = readStoredEstimates();
  const source = list.find(e => e.id === id);
  if (!source) return null;
  const date = todayLocalISO();
  const offset = daysBetween(source.date, source.validUntil);
  const now = Date.now();
  const copy = sanitizeEstimate({
    ...source,
    id: crypto.randomUUID(),
    number: await suggestNextNumber('estimate'),
    status: 'draft',
    createdTs: now,
    updatedTs: now,
    date,
    validUntil: addDays(date, offset !== null && offset >= 0 ? offset : state.estimateValidDays),
    items: source.items.map(it => ({ ...it, id: crypto.randomUUID() })),
    invoices: [],
  });
  list.push(copy);
  if (!writeEstimates(list)) return null;
  await recordNumber(copy.number, 'estimate');
  notify();
  return copy;
}

export async function setEstimateStatus(id, status) {
  if (!MANUAL_ESTIMATE_STATUSES.includes(status)) return null;
  return updateStored(id, () => ({ status }));
}

export async function markEstimateSent(id) {
  const current = readStoredEstimates().list.find(e => e.id === id);
  if (!current || current.status !== 'draft') return current || null;
  return updateStored(id, () => ({ status: 'sent' }));
}

export async function noteInvoiceExported(invoice) {
  const ref = invoice?.estimateRef;
  if (!isPlainObject(ref) || typeof ref.id !== 'string' || !ref.id) return null;
  const number = str(invoice.number).trim();
  if (!number) return null;
  const link = { number, date: str(invoice.date), ts: Date.now() };
  return updateStored(ref.id, (stored) => ({
    status: 'invoiced',
    invoices: [...stored.invoices.filter(l => l.number !== number), link],
  }));
}

export function effectiveStatus(estimate, today = todayLocalISO()) {
  const status = estimate?.status;
  if (OPEN_STATUSES.includes(status) && isISODate(estimate.validUntil) && estimate.validUntil < today) return 'expired';
  return status;
}

export function isExpiringSoon(estimate, today = todayLocalISO()) {
  if (!OPEN_STATUSES.includes(effectiveStatus(estimate, today))) return false;
  if (!isISODate(estimate.validUntil)) return false;
  const left = daysBetween(today, estimate.validUntil);
  return left !== null && left >= 0 && left <= EXPIRING_SOON_DAYS;
}

export function filterEstimates(list, filter = 'open', today = todayLocalISO()) {
  const all = Array.isArray(list) ? list : [];
  if (filter === 'open') return all.filter(e => ['draft', 'sent', 'expired'].includes(effectiveStatus(e, today)));
  if (filter === 'accepted') return all.filter(e => effectiveStatus(e, today) === 'accepted');
  return all.slice();
}

export function depositAmount(deposit, totals) {
  if (!isPlainObject(deposit)) return 0;
  const raw = typeof deposit.value === 'string' ? parseMoney(deposit.value) : Number(deposit.value);
  const value = Number.isFinite(raw) ? raw : 0;
  if (deposit.type === 'percent') return round2((Number(totals?.grand) || 0) * value / 100);
  if (deposit.type === 'amount') return round2(value);
  return 0;
}

export function estimateTotals(estimate) {
  const items = Array.isArray(estimate?.items) ? estimate.items : [];
  const regularItems = items.filter(it => !it.optional);
  const optionalItems = items.filter(it => it.optional);
  const totals = computeTotals(regularItems, estimate?.mode);
  const optionsNet = optionalItems.reduce((sum, it) => round2(sum + round2((Number(it.qty) || 0) * (Number(it.price) || 0))), 0);
  return { totals, regularItems, optionalItems, optionsNet, depositAmount: depositAmount(estimate?.deposit, totals) };
}

export function estimateStats(list, today = todayLocalISO()) {
  const all = Array.isArray(list) ? list : [];
  const openNetByCurrency = {};
  const year = String(today).slice(0, 4);
  let accepted = 0;
  let decided = 0;
  for (const e of all) {
    const status = effectiveStatus(e, today);
    if (OPEN_STATUSES.includes(status)) {
      const cur = e.currency || 'EUR';
      openNetByCurrency[cur] = round2((openNetByCurrency[cur] || 0) + estimateTotals(e).totals.net);
    }
    if (!String(e.date || '').startsWith(year + '-')) continue;
    if (status === 'accepted' || status === 'invoiced') { accepted++; decided++; }
    else if (status === 'declined' || status === 'expired') decided++;
  }
  return { openNetByCurrency, accepted, decided, rate: decided ? accepted / decided : null };
}

export async function getEstimateValidDays() {
  return state.estimateValidDays;
}

export async function setEstimateValidDays(n) {
  const days = Number(n);
  if (!ESTIMATE_VALID_DAY_OPTIONS.includes(days)) return false;
  state.estimateValidDays = days;
  return store.set(ESTIMATE_VALID_DAYS_KEY, String(days));
}

export function onEstimatesChange(fn) {
  if (typeof fn !== 'function') return () => {};
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

async function syncFromOtherTab(e) {
  if (e.storageArea !== localStorage) return;
  if (e.key !== null && e.key !== ESTIMATES_KEY && e.key !== ESTIMATE_VALID_DAYS_KEY) return;
  await reloadEstimates();
}

export function setupEstimates() {
  window.addEventListener('storage', syncFromOtherTab);
}
