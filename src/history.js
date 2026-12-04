import { applyBuyer, buyerByName, renderBuyerNamesMemory, renderRecentCustomerChips, updateBuyerActionUI, updateBuyerHistoryHint } from './buyers.js';
import { onDayChange } from './day.js';
import { applyDueDays, setInvoiceFont, storedDueDays, setInvoiceLayout, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { updateFilenamePreview } from './filename.js';
import { FONT_OPTIONS } from './font-loader.js';
import { $, currencySymbol, esc, isFiniteNum, isPlainObject, moneyHtml, nullishToString, todayLocalISO } from './helpers.js';
import { formatUIDate, setInvoiceLang, t } from './i18n.js';
import { clearEstimateRef, requestReplaceInvoice, setInvoiceUsageRights } from './invoice.js';
import { calcTotals, itemAmount, renderItems, updateItemsFreshHint } from './items.js';
import { LAYOUTS } from './layouts.js';
import { closeModal, openModal } from './modals.js';
import { applyNextInvoiceNumber, getNumberPattern, NUMBER_PATTERN_KEY, updateSuggestNumberChipPreview } from './numbering.js';
import { isExportedSnapshot, paymentState, sanitizePayment, snapshotKey, trimHistory } from './receivables.js';
import { COUNTER_KEY, HISTORY_ENABLED_KEY, HISTORY_KEY, HISTORY_LIMIT, state } from './state.js';
import { filterByPeriod } from './stats.js';
import { store } from './storage.js';
import { flushBoilerplateSave } from './texts.js';
import { toast } from './toast.js';
import { fmt } from './utils.js';

const SNAPSHOT_TEXT_FIELDS = ['number', 'date', 'currency', 'buyerName'];
const _historyListeners = new Set();

export function onHistoryChange(fn) {
  _historyListeners.add(fn);
  return () => _historyListeners.delete(fn);
}

export function notifyHistoryChange() {
  for (const fn of _historyListeners) {
    try { fn(); } catch (e) { console.error(e); }
  }
}

function readStoredHistory() {
  try {
    const v = store.get(HISTORY_KEY);
    return v ? sanitizeHistory(JSON.parse(v)) : null;
  } catch (e) {
    console.warn('[erechnung] Failed to read history:', e?.message || e);
    return null;
  }
}

function stableJson(v) {
  if (!isPlainObject(v)) return JSON.stringify(v ?? null);
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
}

function samePayment(a, b) {
  return stableJson(a ?? null) === stableJson(b ?? null);
}

export async function revertSnapshotPayments(items) {
  const list = readStoredHistory() ?? state.history.slice();
  const changes = [];
  const skipped = [];
  for (const item of Array.isArray(items) ? items : []) {
    let snap = list.find(s => snapshotKey(s) === item.key);
    if (!snap && item.number) {
      const number = nullishToString(item.number).trim();
      const buyer = buyerKey(item.buyerName);
      snap = list.find(s => nullishToString(s.number).trim() === number
        && buyerKey(s.buyerName ?? s.form?.buyer?.name) === buyer
        && samePayment(s.payment, item.applied));
    }
    if (!snap || !samePayment(snap.payment, item.applied)) { skipped.push({ key: item.key, previous: null, ok: false }); continue; }
    changes.push({ key: snapshotKey(snap), payment: item.previous ?? null });
  }
  const results = changes.length ? await setSnapshotPayments(changes) : [];
  return [...results, ...skipped];
}

export async function revertSnapshotPayment(item) {
  const [result] = await revertSnapshotPayments([item]);
  return { ok: !!result?.ok };
}

export async function setSnapshotPayment(key, payment) {
  const [result] = await setSnapshotPayments([{ key, payment }]);
  return { ok: result.ok, previous: result.previous };
}

export async function setSnapshotPayments(changes) {
  const list = readStoredHistory() ?? state.history.slice();
  const results = [];
  for (const change of Array.isArray(changes) ? changes : []) {
    const key = change?.key;
    const idx = list.findIndex(s => snapshotKey(s) === key);
    if (idx < 0) { results.push({ key, previous: null, ok: false }); continue; }
    const snap = list[idx];
    const previous = snap.payment ? structuredClone(snap.payment) : null;
    const wanted = change.payment ?? null;
    const next = wanted === null ? null : sanitizePayment(wanted, snap);
    if (wanted !== null && !next) { results.push({ key, previous, ok: false }); continue; }
    if (samePayment(previous, next)) { results.push({ key, previous, ok: true, changed: false }); continue; }
    const updated = { ...snap };
    setOptional(updated, 'payment', next);
    list[idx] = updated;
    results.push({ key, previous, ok: true, changed: true });
  }
  if (!results.some(r => r.changed)) return results;
  const before = state.history;
  state.history = list;
  if (!(await persistHistory())) {
    state.history = before;
    return results.map(r => ({ ...r, ok: false, changed: false }));
  }
  renderHistoryPicker();
  notifyHistoryChange();
  return results;
}

const SNAPSHOT_AMOUNT_FIELDS = ['net', 'tax'];

const toFiniteNumber = (v) => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return isFiniteNum(n) ? n : null;
};

function sanitizeEstimateRef(ref) {
  if (!isPlainObject(ref)) return null;
  const { id, number, date } = ref;
  if (typeof id !== 'string' || typeof number !== 'string' || typeof date !== 'string') return null;
  return { id, number, date };
}

function setOptional(target, key, value) {
  if (value === null || value === undefined) delete target[key];
  else target[key] = value;
}

export function sanitizeHistoryEntry(h) {
  if (!isPlainObject(h) || !isPlainObject(h.form)) return null;
  const ts = toFiniteNumber(h.ts);
  const total = toFiniteNumber(h.total);
  if (ts === null || total === null) return null;
  const out = { ...h, ts, total, form: { ...h.form } };
  for (const k of SNAPSHOT_TEXT_FIELDS) {
    const v = h[k];
    out[k] = typeof v === 'string' ? v : isFiniteNum(v) ? String(v) : '';
  }
  for (const k of SNAPSHOT_AMOUNT_FIELDS) {
    const n = toFiniteNumber(h[k]);
    if (n === null) delete out[k];
    else out[k] = n;
  }
  out.form.items = Array.isArray(h.form.items) ? h.form.items.filter(isPlainObject) : [];
  out.form.buyer = isPlainObject(h.form.buyer) ? h.form.buyer : {};
  if (h.form.seller !== undefined && !isPlainObject(h.form.seller)) out.form.seller = {};
  setOptional(out, 'estimateRef', sanitizeEstimateRef(h.estimateRef));
  setOptional(out.form, 'estimateRef', sanitizeEstimateRef(h.form.estimateRef));
  setOptional(out.form, 'usageRights', typeof h.form.usageRights === 'string' && h.form.usageRights ? h.form.usageRights : null);
  setOptional(out, 'payment', sanitizePayment(h.payment, out));
  return out;
}

export function sanitizeHistory(list) {
  return Array.isArray(list) ? list.map(sanitizeHistoryEntry).filter(Boolean) : [];
}

export async function loadHistory() {
  try {
    const v = store.get(HISTORY_KEY);
    state.history = v ? sanitizeHistory(JSON.parse(v)) : [];
  } catch (e) {
    console.warn('[erechnung] Failed to load history:', e?.message || e);
    state.history = [];
  }
  try {
    const v = store.get(HISTORY_ENABLED_KEY);
    state.historyEnabled = v === null || v === undefined ? true : v !== 'false';
  } catch (e) {
    console.warn('[erechnung] Failed to load history-enabled flag:', e?.message || e);
    state.historyEnabled = true;
  }
  renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
}

export async function persistHistory() {
  const ok = store.set(HISTORY_KEY, JSON.stringify(state.history));
  if (!ok) toast(t('msg_save_failed'), 'err');
  return ok;
}

export async function persistHistoryEnabled() {
  const ok = store.set(HISTORY_ENABLED_KEY, String(state.historyEnabled));
  if (!ok) toast(t('msg_save_failed'), 'err');
  return ok;
}

function buildHistorySnapshot(invoice) {
  const { texts, totals } = invoice;
  const estimateRef = sanitizeEstimateRef(invoice.estimateRef);
  const usageRights = typeof invoice.usageRights === 'string' ? invoice.usageRights : '';
  const snap = {
    v: 1,
    ts: Date.now(),
    number: invoice.number,
    date: invoice.date,
    total: totals.grand,
    net: totals.net,
    tax: totals.tax,
    currency: invoice.currency,
    buyerName: invoice.buyer.name,
    form: {
      seller: { ...invoice.seller, ...texts },
      buyer: invoice.buyer,
      items: invoice.items.map(it => ({
        desc: it.desc, qty: it.qty, unit: it.unit,
        price: it.price, vat: it.vat,
      })),
      number: invoice.number,
      date: invoice.date,
      delivery: invoice.delivery,
      deliveryEnd: invoice.deliveryEnd,
      due: invoice.due,
      project: invoice.project,
      category: invoice.category,
      taxmode: invoice.mode,
      currency: invoice.currency,
      intro: texts.intro,
      paymentNote: texts.payment_note,
      greeting: texts.greeting,
      signature: texts.signature,
      footnote: texts.footnote,
      invoiceLang: invoice.invoiceLang,
      font: invoice.font,
      layout: invoice.layout,
    },
  };
  if (estimateRef) {
    snap.estimateRef = estimateRef;
    snap.form.estimateRef = { ...estimateRef };
  }
  if (usageRights) snap.form.usageRights = usageRights;
  return snap;
}

function buyerKey(name) {
  return nullishToString(name).trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findNumberConflict(invoice) {
  const number = nullishToString(invoice.number).trim();
  if (!number) return null;
  const snaps = state.history.filter(s => nullishToString(s.number).trim() === number);
  if (snaps.length === 0) return null;
  const buyer = buyerKey(invoice.buyer?.name);
  const other = snaps.find(s => buyerKey(s.buyerName ?? s.form?.buyer?.name) !== buyer);
  const snap = other || snaps[0];
  return { sameBuyer: !other, snap };
}

export async function recordHistoryEntry(invoice, mode = 'exported') {
  if (!state.historyEnabled) return;
  const snap = buildHistorySnapshot(invoice);
  snap.status = mode;
  const number = nullishToString(snap.number).trim();
  const buyer = buyerKey(snap.buyerName);
  const existing = number
    ? state.history.findIndex(s => nullishToString(s.number).trim() === number
      && buyerKey(s.buyerName ?? s.form?.buyer?.name) === buyer)
    : -1;
  if (existing >= 0) {
    const replaced = state.history[existing];
    const kept = sanitizePayment(replaced.payment, replaced);
    if (isExportedSnapshot(snap)) {
      if (kept) snap.payment = kept;
      else if (!isExportedSnapshot(replaced)) snap.payment = { status: 'open' };
    }
    state.history[existing] = snap;
  } else {
    if (isExportedSnapshot(snap)) snap.payment = { status: 'open' };
    state.history.unshift(snap);
    state.history = trimHistory(state.history, HISTORY_LIMIT, todayLocalISO());
  }
  await persistHistory();
  renderHistoryPicker();
  renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
  notifyHistoryChange();
}

const historyFilter = { search: '', period: 'all', payment: 'all' };
const HISTORY_PAY_FILTERS = ['all', 'open', 'overdue', 'paid', 'void', 'unknown'];

export function presetHistoryFilter({ search, period, payment } = {}) {
  if (typeof search === 'string') historyFilter.search = search;
  if (typeof period === 'string') historyFilter.period = period;
  if (HISTORY_PAY_FILTERS.includes(payment)) historyFilter.payment = payment;
  const s = document.getElementById('historySearch');
  const p = document.getElementById('historyPeriod');
  const pay = document.getElementById('historyPayFilter');
  if (s) s.value = historyFilter.search;
  if (p) p.value = historyFilter.period;
  if (pay) pay.value = historyFilter.payment;
  renderHistoryPicker();
}

function resetHistoryFilter() {
  presetHistoryFilter({ search: '', period: 'all', payment: 'all' });
}

function historyPaymentKind(snap, today, dueDays) {
  return getSnapshotStatus(snap) === 'exported' ? paymentState(snap, today, { dueDays }).kind : 'draft';
}

function matchesPayFilter(kind, filter) {
  if (filter === 'all') return true;
  if (filter === 'open') return kind === 'open' || kind === 'overdue';
  return kind === filter;
}

export function getSnapshotStatus(snap) {
  if (snap.status === 'draft' || snap.status === 'exported') return snap.status;
  return snap.imported ? 'draft' : 'exported';
}

export function snapshotSearchHaystack(s) {
  const parts = [
    s.number || '',
    s.date || '',
    s.buyerName || '',
    `${fmt(s.total)} ${currencySymbol(s.currency)}`,
    s.form?.project || '',
    s.form?.category || '',
  ];
  return parts.join(' ').toLowerCase();
}

function getFilteredHistory(today, dueDays) {
  const period = historyFilter.period || 'all';
  const payment = historyFilter.payment || 'all';
  const tokens = (historyFilter.search || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const indexed = state.history.map((snap, idx) => ({ snap, idx }));
  let out = indexed;
  if (period !== 'all') {
    const allowed = new Set(filterByPeriod(state.history, period));
    out = out.filter(({ snap }) => allowed.has(snap));
  }
  if (tokens.length) {
    out = out.filter(({ snap }) => {
      const hay = snapshotSearchHaystack(snap);
      return tokens.every(tok => hay.includes(tok));
    });
  }
  if (payment !== 'all') {
    out = out.filter(({ snap }) => matchesPayFilter(historyPaymentKind(snap, today, dueDays), payment));
  }
  return out;
}

export function updateHistoryCountLabel() {
  const el = document.getElementById('historyCount');
  if (!el) return;
  el.textContent = t('history_count_label', {
    n: String(state.history.length),
    limit: String(HISTORY_LIMIT),
  });
}

let _historyConfirmIdx = null;

export function renderHistoryPicker() {
  const list = $('historyList');
  if (!list) return;
  updateHistoryCountLabel();
  list.innerHTML = '';
  if (state.history.length === 0) {
    _historyConfirmIdx = null;
    list.innerHTML = `<li class="history-row-empty">
      <div class="empty-state">
        <h3>${esc(t('empty_history_title'))}</h3>
        <p>${esc(t('empty_history_body'))}</p>
        <button type="button" class="primary" id="emptyHistoryCta">${esc(t('empty_history_cta'))}</button>
      </div>
    </li>`;
    document.getElementById('emptyHistoryCta')?.addEventListener('click', closeHistoryModal);
    return;
  }
  const today = todayLocalISO();
  const dueDays = storedDueDays();
  const filtered = getFilteredHistory(today, dueDays);
  if (filtered.length === 0) {
    list.innerHTML = `<li class="history-row-empty">
      <div class="empty-state">
        <h3>${esc(t('empty_filter_title'))}</h3>
        <p>${esc(t('empty_filter_body'))}</p>
        <button type="button" class="tiny-btn" id="emptyFilterCta">${esc(t('empty_filter_cta'))}</button>
      </div>
    </li>`;
    document.getElementById('emptyFilterCta')?.addEventListener('click', resetHistoryFilter);
    return;
  }
  const formatTotal = (n, currency) => `${fmt(n)} ${currencySymbol(currency)}`.trim();
  const formatDate = (iso) => {
    if (!iso) return '';
    return formatUIDate(iso);
  };
  for (const { snap: e, idx: i } of filtered) {
    const li = document.createElement('li');
    li.className = 'history-row';
    li.dataset.idx = String(i);
    const status = getSnapshotStatus(e);
    const statusLabel = t('history_status_' + status);
    const payKind = status === 'exported' ? historyPaymentKind(e, today, dueDays) : null;
    const payBadge = payKind && payKind !== 'draft'
      ? `<span class="status-pill pay-${esc(payKind)}">${esc(t('pay_status_' + payKind))}</span>`
      : '';
    const confirming = _historyConfirmIdx === i;
    const actions = confirming
      ? `<span class="note-small">${esc(t('confirm_delete_short'))}</span>
         <button class="link-accent history-delete-yes" type="button" data-idx="${i}">${esc(t('confirm_yes'))}</button>
         <button class="link-muted history-delete-no" type="button" data-idx="${i}">${esc(t('confirm_no'))}</button>`
      : `${payKind === 'paid' || payKind === 'void' ? `<button class="link-muted history-reopen-btn" type="button" data-idx="${i}" aria-label="${esc(t('aria_history_reopen', { number: e.number || '—' }))}">${esc(t('history_reopen'))}</button>` : ''}
         <button class="link-plain history-reload-btn" type="button" data-idx="${i}">${esc(t('btn_history_reload'))}</button>
         <button class="link-faint history-delete-btn" type="button" data-idx="${i}">${esc(t('btn_delete'))}</button>`;
    li.innerHTML = `
      <div class="h-num">${esc(e.number || '—')}</div>
      <div class="h-buyer"><span class="h-buyer-name">${esc(e.buyerName || '—')}</span>${status === 'exported' ? '' : `<span class="status-pill ${status}">${esc(statusLabel)}</span>`}</div>
      <div class="h-date">${esc(formatDate(e.date))}</div>
      <div class="h-total">${moneyHtml(formatTotal(e.total, e.currency))}${payBadge}</div>
      <div class="history-row-actions">${actions}</div>
    `;
    list.appendChild(li);
  }
  list.querySelectorAll('.history-reload-btn').forEach(btn => {
    btn.addEventListener('click', () => cloneFromHistory(Number(btn.dataset.idx)));
  });
  list.querySelectorAll('.history-reopen-btn').forEach(btn => {
    btn.addEventListener('click', () => reopenFromHistory(Number(btn.dataset.idx)));
  });
  list.querySelectorAll('.history-delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _historyConfirmIdx = Number(btn.dataset.idx);
      renderHistoryPicker();
    });
  });
  list.querySelectorAll('.history-delete-no').forEach(btn => {
    btn.addEventListener('click', () => {
      _historyConfirmIdx = null;
      renderHistoryPicker();
    });
  });
  list.querySelectorAll('.history-delete-yes').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.idx);
      _historyConfirmIdx = null;
      await deleteHistoryEntry(idx);
    });
  });
}

function focusHistoryRow(idx) {
  const row = $('historyList')?.querySelector(`.history-reload-btn[data-idx="${idx}"]`);
  if (row) row.focus();
}

async function reopenFromHistory(idx) {
  const snap = state.history[idx];
  if (!snap) return;
  const key = snapshotKey(snap);
  const applied = { status: 'open' };
  const { ok, previous } = await setSnapshotPayment(key, applied);
  if (!ok) { toast(t('msg_recv_missing'), 'err'); return; }
  focusHistoryRow(idx);
  toast(t('msg_recv_reopened', { number: snap.number || '—' }), 'ok', {
    action: {
      label: t('toast_undo'),
      run: async () => {
        const undo = await revertSnapshotPayment({ key, applied, previous, number: snap.number, buyerName: snap.buyerName });
        if (!undo.ok) toast(t('msg_recv_missing'), 'err');
      },
    },
  });
}

export async function applyHistorySnapshot(snap) {
  flushBoilerplateSave();
  const f = snap.form || {};

  applyBuyer(f.buyer || {});
  $('buyerPicker').value = buyerByName(f.buyer && f.buyer.name)?.id || '';

  state.items = (f.items || []).map(it => ({
    id: crypto.randomUUID(),
    desc: it.desc || '',
    qty: itemAmount(it.qty, 1),
    unit: it.unit || 'C62',
    price: itemAmount(it.price, 0),
    vat: it.vat ?? 20,
  }));
  renderItems();

  $('r_project').value = nullishToString(f.project);
  $('r_category').value = nullishToString(f.category);
  if (f.taxmode) $('r_taxmode').value = f.taxmode;
  if (f.currency) $('r_currency').value = f.currency;

  if (getSnapshotStatus(snap) === 'exported') {
    $('r_intro').value = nullishToString(f.intro);
    $('r_payment_note').value = nullishToString(f.paymentNote);
    $('r_greeting').value = nullishToString(f.greeting);
    $('r_signature').value = nullishToString(f.signature);
    $('r_footnote').value = nullishToString(f.footnote);
  }

  if (f.invoiceLang) setInvoiceLang(f.invoiceLang, { reloadBoilerplate: false });
  if (f.font && FONT_OPTIONS[f.font]) setInvoiceFont(f.font);
  if (f.layout && LAYOUTS[f.layout]) setInvoiceLayout(f.layout);

  clearEstimateRef();
  setInvoiceUsageRights(f.usageRights ?? '');
  state.dueDays = storedDueDays();

  $('r_number').value = '';
  $('r_date').value = todayLocalISO();
  $('r_delivery').value = '';
  $('r_delivery_end').value = '';

  await applyNextInvoiceNumber();

  calcTotals();
  updateFilenamePreview();
  updateBuyerHistoryHint();
  applyDueDays();
  updateDeliveryPeriodUI();
  updateBuyerActionUI();
  renderRecentCustomerChips();
  updateSummaryValues();
}

export async function cloneFromHistory(idx) {
  if (idx === undefined || !state.history[idx]) {
    toast(t('msg_history_no_select'), 'err'); return;
  }
  const snap = state.history[idx];
  closeHistoryModal();
  await requestReplaceInvoice(async () => {
    await applyHistorySnapshot(snap);
    toast(snap.imported ? t('msg_history_clone_partial') : t('msg_history_cloned'), 'ok');
  });
}

export function latestExportedSnapshot() {
  return state.history.find(s => getSnapshotStatus(s) === 'exported') || null;
}

export function mostRecentExport() {
  return state.history.reduce((latest, s) =>
    getSnapshotStatus(s) === 'exported' && (!latest || (s.ts || 0) > (latest.ts || 0)) ? s : latest, null);
}

export function updateDuplicateLastVisibility() {
  const btn = document.getElementById('duplicateLast');
  if (!btn) return;
  btn.setAttribute('aria-disabled', String(!latestExportedSnapshot()));
}

async function deleteHistoryEntry(idx) {
  if (idx === undefined || !state.history[idx]) {
    toast(t('msg_history_no_select'), 'err'); return;
  }
  state.history.splice(idx, 1);
  await persistHistory();
  renderHistoryPicker();
  renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
  notifyHistoryChange();
  toast(t('msg_history_deleted'), 'ok');
}

async function clearAllHistory() {
  if (state.history.length === 0) return;
  state.history = [];
  await persistHistory();
  renderHistoryPicker();
  renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
  notifyHistoryChange();
  toast(t('msg_history_cleared'), 'ok');
}

export function openHistoryModal() {
  const modal = $('historyModal');
  if (!modal) return;
  openModal(modal);
  renderHistoryPicker();
}
export function closeHistoryModal() {
  const modal = $('historyModal');
  if (!modal) return;
  closeModal(modal);
}

async function syncFromOtherTab(e) {
  if (e.storageArea !== localStorage) return;
  const all = e.key === null;
  if (all || e.key === HISTORY_KEY) {
    await loadHistory();
    renderHistoryPicker();
    updateHistoryCountLabel();
    renderBuyerNamesMemory();
    updateDuplicateLastVisibility();
    notifyHistoryChange();
  }
  if (all || e.key === NUMBER_PATTERN_KEY) {
    const field = $('r_number_pattern');
    if (document.activeElement !== field) field.value = await getNumberPattern();
  }
  if (all || [HISTORY_KEY, COUNTER_KEY, NUMBER_PATTERN_KEY].includes(e.key)) await updateSuggestNumberChipPreview();
}

export function setupHistory() {
  window.addEventListener('storage', syncFromOtherTab);
  $('historyClose').addEventListener('click', closeHistoryModal);
  $('historyModal').addEventListener('click', (e) => {
    if (e.target === $('historyModal')) closeHistoryModal();
  });
  $('historyClearAll').addEventListener('click', () => {
    if (state.history.length === 0) return;
    $('historyClearAll').hidden = true;
    const label = document.getElementById('historyClearConfirmLabel');
    if (label) label.textContent = t('clear_all_confirm', { count: String(state.history.length) });
    $('historyClearConfirm').hidden = false;
  });
  $('historyClearYes').addEventListener('click', async () => {
    $('historyClearConfirm').hidden = true;
    $('historyClearAll').hidden = false;
    await clearAllHistory();
  });
  $('historyClearNo').addEventListener('click', () => {
    $('historyClearConfirm').hidden = true;
    $('historyClearAll').hidden = false;
  });
  $('historySearch').addEventListener('input', (e) => {
    historyFilter.search = e.target.value;
    renderHistoryPicker();
  });
  $('historyPeriod').addEventListener('change', (e) => {
    historyFilter.period = e.target.value;
    renderHistoryPicker();
  });
  $('historyPayFilter').addEventListener('change', (e) => {
    historyFilter.payment = HISTORY_PAY_FILTERS.includes(e.target.value) ? e.target.value : 'all';
    renderHistoryPicker();
  });
  onHistoryChange(renderHistoryPicker);
  onDayChange(renderHistoryPicker);
  $('historyEnable').addEventListener('change', async (e) => {
    state.historyEnabled = e.target.checked;
    await persistHistoryEnabled();
    notifyHistoryChange();
  });
}
