import { applyBuyer, buyerById, clearBuyer, collectBuyer, defaultBuyerCountry, renderRecentCustomerChips, updateBuyerActionUI, updateBuyerHistoryHint } from './buyers.js';
import { defaultVatForCountry } from './countries.js';
import { applyDueDays, setDueDays, setInvoiceFont, setInvoiceLayout, storedDueDays, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { detachEstimate, flushEstimateSave, isEstimateOpen } from './estimate-editor.js';
import { updateFilenamePreview } from './filename.js';
import { FONT_OPTIONS } from './font-loader.js';
import { $, isPlainObject, nullishToString, todayLocalISO } from './helpers.js';
import { applyHistorySnapshot, latestExportedSnapshot, mostRecentExport } from './history.js';
import { effectiveInvoiceLang, formatUIDate, INVOICE_LANG, setInvoiceLang, t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { addItem, calcTotals, itemAmount, renderItems } from './items.js';
import { LAYOUTS } from './layouts.js';
import { applyNextInvoiceNumber, keepUnusedInvoiceNumber } from './numbering.js';
import { schedulePreviewRender } from './preview.js';
import { closeOverflowMenu, openOverflowMenu, setActiveTab } from './shell.js';
import { state } from './state.js';
import { applyBoilerplate, collectBoilerplate, flushBoilerplateSave, getTerms, termsOnInvoices } from './texts.js';
import { toast } from './toast.js';
import { computeTotals } from './totals.js';
import { showEditor, updateBreadcrumb } from './views.js';

const BUYER_FIELD_IDS = {
  name: 'b_name', name2: 'b_name2', line1: 'b_line1', zip: 'b_zip', city: 'b_city', country: 'b_country',
  vat: 'b_vat', email: 'b_email', phone: 'b_phone', siret: 'b_siret', reference: 'b_reference',
};

let _estimateRef = null;
let _stash = null;
let _exportedSig = null;
let _discardAction = null;

const invoiceItems = () => state.items.map(({ optional, ...it }) => ({ ...it }));

export function dueDateFor(dateISO) {
  const [y, m, d] = (dateISO || todayLocalISO()).split('-').map(Number);
  const due = new Date(y, m - 1, d);
  due.setDate(due.getDate() + state.dueDays);
  return todayLocalISO(due);
}

export function collectInvoice() {
  const mode = $('r_taxmode').value;
  const date = $('r_date').value;
  const items = invoiceItems();
  return {
    seller: { ...state.seller },
    buyer: collectBuyer(),
    number: $('r_number').value.trim(),
    date,
    delivery: $('r_delivery').value,
    deliveryEnd: $('r_delivery_end').value,
    due: dueDateFor(date),
    currency: $('r_currency').value || 'EUR',
    mode,
    note: $('r_note').value.trim(),
    project: $('r_project').value.trim(),
    category: $('r_category').value.trim(),
    texts: collectBoilerplate(),
    items,
    totals: computeTotals(items, mode),
    invoiceLang: INVOICE_LANG || '',
    font: state.font,
    layout: state.layout,
    docType: 'invoice',
    estimateRef: _estimateRef ? { ..._estimateRef } : null,
    usageRights: $('r_usage_rights').value.trim(),
    terms: termsOnInvoices() ? getTerms(effectiveInvoiceLang()) : '',
  };
}

function renderEstimateRefUI() {
  const banner = document.getElementById('invoiceEstimateRef');
  if (banner) {
    banner.hidden = !_estimateRef;
    if (_estimateRef) {
      const date = formatUIDate(_estimateRef.date);
      $('invoiceEstimateRefText').textContent = t('invoice_estimate_ref', { number: _estimateRef.number, date });
    }
  }
  const block = document.getElementById('usageRightsBlock');
  if (block) block.hidden = !(_estimateRef || $('r_usage_rights').value.trim());
}

export function currentEstimateRef() {
  return _estimateRef ? { ..._estimateRef } : null;
}

export function clearEstimateRef() {
  const had = !!_estimateRef;
  _estimateRef = null;
  renderEstimateRefUI();
  if (had) schedulePreviewRender();
}

export function setInvoiceUsageRights(text) {
  $('r_usage_rights').value = nullishToString(text);
  renderEstimateRefUI();
  schedulePreviewRender();
}

function selectValue(id, value) {
  const el = $(id);
  if (el && [...el.options].some(o => o.value === value)) el.value = value;
}

export function applyNewInvoiceDefaults() {
  const form = mostRecentExport()?.form || {};
  $('b_country').value = defaultBuyerCountry();
  selectValue('r_taxmode', form.taxmode || 'S');
  selectValue('r_currency', form.currency || 'EUR');
}

async function resetInvoiceForm({ keepUnusedNumber = false } = {}) {
  clearBuyer();
  applyNewInvoiceDefaults();
  $('buyerPicker').value = '';

  state.items = [];
  addItem({ desc: '', qty: 1, price: 0 });

  $('r_project').value = '';
  $('r_category').value = '';
  $('r_note').value = '';
  $('r_usage_rights').value = '';
  $('r_date').value = todayLocalISO();
  $('r_delivery').value = '';
  $('r_delivery_end').value = '';
  _estimateRef = null;
  state.dueDays = storedDueDays();

  if (keepUnusedNumber) await keepUnusedInvoiceNumber();
  else await applyNextInvoiceNumber();

  calcTotals();
  updateFilenamePreview();
  updateBuyerHistoryHint();
  applyDueDays();
  updateDeliveryPeriodUI();
  updateBuyerActionUI();
  renderRecentCustomerChips();
  updateSummaryValues();
  refreshInlineValidation();
  renderEstimateRefUI();
  updateBreadcrumb();
  setActiveTab('buyer');
  schedulePreviewRender();
}

async function newInvoice(opts) {
  const before = $('r_number').value;
  await resetInvoiceForm(opts);
  toast(t($('r_number').value === before ? 'msg_new_invoice_kept' : 'msg_new_invoice'), 'ok');
}

async function duplicateLastInvoice() {
  const snap = latestExportedSnapshot();
  if (!snap) {
    toast(t('msg_duplicate_no_history'), 'err');
    return;
  }
  state.dueDays = storedDueDays();
  await applyHistorySnapshot(snap);
  renderEstimateRefUI();
  updateBreadcrumb();
  setActiveTab('buyer');
  toast(t('msg_duplicated_last'), 'ok');
}

function readBuyerFields() {
  const out = {};
  for (const [k, id] of Object.entries(BUYER_FIELD_IDS)) out[k] = $(id).value;
  return out;
}

function itemsArePristine(items) {
  return items.length === 0 || (items.length === 1
    && !nullishToString(items[0].desc).trim()
    && (Number(items[0].price) || 0) === 0);
}

function draftIsDirty(d) {
  const buyer = d.buyer || {};
  if (nullishToString(buyer.name).trim() || nullishToString(buyer.line1).trim()) return true;
  if ([d.project, d.category, d.note, d.usageRights].some(v => nullishToString(v).trim())) return true;
  if (d.estimateRef) return true;
  return !itemsArePristine(d.items || []);
}

export function captureInvoiceDraft() {
  return {
    buyer: readBuyerFields(),
    buyerId: $('buyerPicker').value,
    items: invoiceItems(),
    number: $('r_number').value,
    date: $('r_date').value,
    delivery: $('r_delivery').value,
    deliveryEnd: $('r_delivery_end').value,
    dueDays: state.dueDays,
    currency: $('r_currency').value,
    mode: $('r_taxmode').value,
    project: $('r_project').value,
    category: $('r_category').value,
    note: $('r_note').value,
    usageRights: $('r_usage_rights').value,
    estimateRef: _estimateRef ? { ..._estimateRef } : null,
    invoiceLang: INVOICE_LANG || '',
    font: state.font,
    layout: state.layout,
    texts: collectBoilerplate(),
  };
}

export function stashInvoiceDraft() {
  flushBoilerplateSave();
  resetNewInvoiceConfirm();
  _stash = captureInvoiceDraft();
}

export async function applyInvoiceDraft(draft) {
  if (!isPlainObject(draft)) return;
  flushBoilerplateSave();

  applyBuyer(isPlainObject(draft.buyer) ? draft.buyer : {});
  $('buyerPicker').value = buyerById(draft.buyerId) ? draft.buyerId : '';

  const defaultVat = defaultVatForCountry(state.seller.country);
  state.items = (Array.isArray(draft.items) ? draft.items : []).map(it => ({
    id: it.id || crypto.randomUUID(),
    desc: nullishToString(it.desc),
    qty: itemAmount(it.qty, 1),
    unit: it.unit || 'C62',
    price: itemAmount(it.price, 0),
    vat: it.vat ?? defaultVat,
  }));
  if (state.items.length === 0) addItem({ desc: '', qty: 1, price: 0 });
  else renderItems();

  $('r_number').value = nullishToString(draft.number);
  $('r_date').value = nullishToString(draft.date);
  $('r_delivery').value = nullishToString(draft.delivery);
  $('r_delivery_end').value = nullishToString(draft.deliveryEnd);
  selectValue('r_currency', draft.currency);
  selectValue('r_taxmode', draft.mode);
  $('r_project').value = nullishToString(draft.project);
  $('r_category').value = nullishToString(draft.category);
  $('r_note').value = nullishToString(draft.note);
  $('r_usage_rights').value = nullishToString(draft.usageRights);
  _estimateRef = isPlainObject(draft.estimateRef) ? { ...draft.estimateRef } : null;

  if (isPlainObject(draft.texts)) {
    setInvoiceLang(draft.invoiceLang || '', { reloadBoilerplate: false });
    applyBoilerplate(draft.texts);
  } else {
    setInvoiceLang(draft.invoiceLang || '');
  }
  if (FONT_OPTIONS[draft.font]) setInvoiceFont(draft.font);
  if (LAYOUTS[draft.layout]) setInvoiceLayout(draft.layout);
  const due = Number(draft.dueDays);
  setDueDays(Number.isFinite(due) && due >= 0 ? due : storedDueDays(), { persist: false });

  calcTotals();
  updateFilenamePreview();
  updateBuyerHistoryHint();
  updateDeliveryPeriodUI();
  updateBuyerActionUI();
  renderRecentCustomerChips();
  updateSummaryValues();
  refreshInlineValidation();
  renderEstimateRefUI();
  updateBreadcrumb();
  schedulePreviewRender();
}

export function isInvoiceDirty() {
  if (isEstimateOpen()) return _stash ? draftIsDirty(_stash) : false;
  return draftIsDirty(captureInvoiceDraft());
}

function currentInvoiceDraft() {
  return isEstimateOpen() ? _stash : captureInvoiceDraft();
}

export function markInvoiceExported() {
  _exportedSig = JSON.stringify(captureInvoiceDraft());
}

export function hasUnexportedInvoiceWork() {
  if (!isInvoiceDirty()) return false;
  const d = currentInvoiceDraft();
  return !d || JSON.stringify(d) !== _exportedSig;
}

export function invoiceDraftDefaults() {
  const d = currentInvoiceDraft() || captureInvoiceDraft();
  return { currency: d.currency, mode: d.mode, font: d.font, layout: d.layout, invoiceLang: d.invoiceLang };
}

export function invoiceDraftSummary() {
  const d = isEstimateOpen() && _stash ? _stash : captureInvoiceDraft();
  return { number: nullishToString(d.number).trim(), buyerName: nullishToString(d.buyer?.name).trim() };
}

function armDiscardConfirm(action) {
  _discardAction = action;
  $('newInvoice').hidden = true;
  $('duplicateLast').hidden = true;
  $('newInvoiceConfirm').hidden = false;
  openOverflowMenu();
  $('newInvoiceYes').focus();
}

export function resetNewInvoiceConfirm() {
  _discardAction = null;
  const row = document.getElementById('newInvoiceConfirm');
  if (!row || row.hidden) return false;
  row.hidden = true;
  $('newInvoice').hidden = false;
  $('duplicateLast').hidden = false;
  return true;
}

function closeMenuUnlessArmed() {
  if (!_discardAction) closeOverflowMenu({ restoreFocus: true });
}

export async function releaseEstimate() {
  if (!isEstimateOpen()) return;
  await flushEstimateSave();
  detachEstimate();
  const stash = _stash;
  _stash = null;
  if (stash) await applyInvoiceDraft(stash);
  else await resetInvoiceForm({ keepUnusedNumber: true });
}

export async function openInvoiceEditor({ from, tab, fresh } = {}) {
  await releaseEstimate();
  await showEditor('invoice', { from, tab, fresh });
}

export async function requestReplaceInvoice(action, { from, tab, fresh } = {}) {
  await openInvoiceEditor({ from, tab, fresh });
  if (isInvoiceDirty()) { armDiscardConfirm(action); return; }
  await action();
}

export async function requestNewInvoice({ from, keepUnusedNumber = false } = {}) {
  await requestReplaceInvoice(() => newInvoice({ keepUnusedNumber }), { from, fresh: true });
}

export async function requestDuplicateLast({ from } = {}) {
  if (!latestExportedSnapshot()) {
    toast(t('msg_duplicate_no_history'), 'err');
    return;
  }
  await requestReplaceInvoice(duplicateLastInvoice, { from });
}

export function setupInvoice() {
  $('newInvoice').addEventListener('click', async () => {
    await requestNewInvoice({ from: $('overflowToggle') });
    closeMenuUnlessArmed();
  });
  $('newInvoiceYes').addEventListener('click', async () => {
    const action = _discardAction || newInvoice;
    resetNewInvoiceConfirm();
    closeOverflowMenu({ restoreFocus: true });
    await action();
  });
  $('newInvoiceNo').addEventListener('click', () => {
    resetNewInvoiceConfirm();
    closeOverflowMenu({ restoreFocus: true });
  });
  $('duplicateLast').addEventListener('click', async () => {
    await requestDuplicateLast({ from: $('overflowToggle') });
    closeMenuUnlessArmed();
  });
  $('removeEstimateRef').addEventListener('click', () => {
    clearEstimateRef();
    $('tab-details').focus();
  });
}
