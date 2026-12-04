import { applyBuyer, buyerById, collectBuyer, renderRecentCustomerChips, updateBuyerActionUI, updateBuyerHistoryHint } from './buyers.js';
import { defaultVatForCountry } from './countries.js';
import { renderDayChips, setInvoiceFont, setInvoiceLayout, storedDueDays, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { estimateToInvoiceDraft } from './estimate-to-invoice.js';
import { estimateTotals, getEstimate, newEstimateDraft, onEstimatesChange, saveEstimate, setEstimateValidDays } from './estimates.js';
import { updateEstimateFilenamePreview } from './filename.js';
import { FONT_OPTIONS } from './font-loader.js';
import { $, currencySymbol, esc, isPlainObject, nullishToString, parseInvoiceDate, parseMoney, todayLocalISO } from './helpers.js';
import { CURRENT_LANG, effectiveInvoiceLang, formatUIDate, setInvoiceLang, t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { applyInvoiceDraft, invoiceDraftDefaults, requestReplaceInvoice, resetNewInvoiceConfirm, stashInvoiceDraft } from './invoice.js';
import { addItem, calcTotals, itemAmount, renderItems } from './items.js';
import { LAYOUTS } from './layouts.js';
import { closeModal, openModal } from './modals.js';
import { suggestNextNumber } from './numbering.js';
import { schedulePreviewRender } from './preview.js';
import { setActiveTab } from './shell.js';
import { state } from './state.js';
import { I18N } from './strings.js';
import { boilerplateFor, estimateDefaultTexts, flushBoilerplateSave, flushEstimateTextsSave, getTerms, setTerms, updateEstimateTextBlocksDirtyUI } from './texts.js';
import { toast } from './toast.js';
import { fmt, round2 } from './utils.js';
import { showEditor, updateBreadcrumb } from './views.js';

const AUTOSAVE_MS = 800;
const DAY_MS = 86400000;

let _est = null;
let _persisted = false;
let _baselineSig = '';
let _statusDirty = false;
let _saveTimer = null;
let _paymentDays = 14;
let _convert = null;
let _deletedNoticeShown = false;

function addDays(iso, days) {
  const d = parseInvoiceDate(iso || todayLocalISO());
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

function localDate(iso) {
  return formatUIDate(nullishToString(iso));
}

function selectValue(id, value) {
  const el = $(id);
  if (el && [...el.options].some(o => o.value === value)) el.value = value;
}

export function isEstimateOpen() {
  return _est !== null;
}

export function openEstimateId() {
  return _est ? _est.id : null;
}

export function formDeposit() {
  const type = $('est_deposit_type')?.value || 'none';
  if (type === 'none') return { type, value: 0 };
  const n = parseMoney($('est_deposit_value').value);
  return { type, value: Number.isFinite(n) && n >= 0 ? n : 0 };
}

function formFields() {
  const picked = $('buyerPicker').value;
  return {
    number: $('est_number').value.trim(),
    date: $('est_date').value,
    validUntil: $('est_valid_until').value,
    paymentDays: _paymentDays,
    buyerId: buyerById(picked) ? picked : '',
    buyer: collectBuyer(),
    items: state.items.map(it => ({
      id: it.id, desc: it.desc, qty: it.qty, unit: it.unit, price: it.price, vat: it.vat, optional: !!it.optional,
    })),
    deposit: formDeposit(),
    currency: $('r_currency').value || 'EUR',
    mode: $('r_taxmode').value,
    project: $('r_project').value.trim(),
    category: $('r_category').value.trim(),
    delivery: $('r_delivery').value,
    deliveryEnd: $('r_delivery_end').value,
    invoiceLang: effectiveInvoiceLang(),
    font: state.font,
    layout: state.layout,
    texts: { intro: $('est_intro').value, closing: $('est_closing').value, usageRights: $('est_usage_rights').value },
    terms: $('est_terms').value,
    attachTerms: $('est_attach_terms').checked,
    acceptanceBlock: $('est_acceptance').checked,
    note: $('est_note').value,
  };
}

function currentStored() {
  return { ..._est, ...formFields(), status: _est.status, invoices: _est.invoices || [] };
}

export function estimateObject(stored) {
  const lang = stored.invoiceLang || CURRENT_LANG;
  const bp = boilerplateFor(lang);
  const sums = estimateTotals(stored);
  const texts = isPlainObject(stored.texts) ? stored.texts : {};
  const deposit = isPlainObject(stored.deposit) ? stored.deposit : { type: 'none', value: 0 };
  return {
    ...stored,
    docType: 'estimate',
    seller: { ...state.seller },
    texts: {
      intro: nullishToString(texts.intro),
      closing: nullishToString(texts.closing),
      usageRights: nullishToString(texts.usageRights),
      greeting: bp.greeting,
      signature: bp.signature,
    },
    regularItems: sums.regularItems,
    optionalItems: sums.optionalItems,
    totals: sums.totals,
    optionsNet: sums.optionsNet,
    deposit: { type: deposit.type, value: deposit.value, amount: sums.depositAmount },
  };
}

export function collectEstimate() {
  return _est ? estimateObject(currentStored()) : null;
}

async function saveOpenEstimate({ force = false } = {}) {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  if (!_est) return null;
  const fields = formFields();
  const sig = JSON.stringify(fields);
  if (!force && sig === _baselineSig && !_statusDirty) return null;
  const stored = getEstimate(_est.id);
  if (_persisted && !stored) {
    noticeDeletedEstimate();
    return null;
  }
  const record = {
    ..._est,
    ...fields,
    status: _statusDirty || !stored ? _est.status : stored.status,
    invoices: stored ? stored.invoices : (_est.invoices || []),
  };
  _est = record;
  _baselineSig = sig;
  _statusDirty = false;
  _persisted = true;
  const saved = await saveEstimate(record);
  if (isPlainObject(saved) && _est && _est.id === saved.id) {
    _est = { ..._est, number: saved.number, status: saved.status, invoices: saved.invoices, createdTs: saved.createdTs, updatedTs: saved.updatedTs };
    if ($('est_number').value.trim() !== saved.number) {
      $('est_number').value = saved.number;
      _baselineSig = JSON.stringify(formFields());
      updateBreadcrumb();
      updateEstimateFilenamePreview();
    }
    renderEstimateMeta();
  }
  return saved;
}

function noticeDeletedEstimate() {
  if (_deletedNoticeShown) return;
  _deletedNoticeShown = true;
  const id = _est.id;
  toast(t('msg_estimate_deleted_elsewhere'), 'err', {
    action: {
      label: t('est_restore_deleted'),
      run: () => {
        if (!_est || _est.id !== id || getEstimate(id)) return;
        _persisted = false;
        _deletedNoticeShown = false;
        saveOpenEstimate({ force: true });
      },
    },
  });
}

function scheduleEstimateSave() {
  if (!_est) return;
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    _saveTimer = null;
    saveOpenEstimate();
  }, AUTOSAVE_MS);
}

export function flushEstimateSave() {
  return saveOpenEstimate();
}

export function detachEstimate() {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  _est = null;
  _persisted = false;
  _statusDirty = false;
  _deletedNoticeShown = false;
  _baselineSig = '';
}

function renderValidChips() {
  const days = daysBetween($('est_date').value, $('est_valid_until').value);
  const host = $('estValidChips');
  const standard = [...host.querySelectorAll('button[data-days]')].some(b => parseInt(b.dataset.days, 10) === days);
  renderDayChips(host, standard ? days : NaN);
}

function renderPaymentChips() {
  renderDayChips($('estPaymentChips'), _paymentDays);
  $('estPaymentDisplay').textContent = t('f_est_payment_display', { n: String(_paymentDays) });
}

function renderDepositField() {
  const type = $('est_deposit_type').value;
  $('est_deposit_value').hidden = type === 'none';
  const sym = $('estDepositUnit');
  if (sym) {
    sym.hidden = type === 'none';
    sym.textContent = type === 'percent' ? '%' : currencySymbol($('r_currency').value || 'EUR');
  }
}

function refreshTermsLabel() {
  const label = $('lbl_est_terms');
  if (label) label.textContent = t('f_terms', { lang: effectiveInvoiceLang().toUpperCase() });
}

export function refreshEstimateTermsState() {
  if (!_est) return;
  $('estTermsOutdated').hidden = $('est_terms').value === getTerms(effectiveInvoiceLang());
}

function renderEstimateMeta() {
  if (!_est) return;
  const select = $('est_status');
  const invoicedOpt = select.querySelector('option[value="invoiced"]');
  if (invoicedOpt) invoicedOpt.disabled = _est.status !== 'invoiced';
  select.value = _est.status;
  const list = $('estInvoicesList');
  const links = Array.isArray(_est.invoices) ? _est.invoices : [];
  list.innerHTML = links.length
    ? links.map(l => `<li>${esc(t('est_linked_invoice_row', { number: l.number, date: localDate(l.date) }))}</li>`).join('')
    : `<li class="est-linked-none">${esc(t('est_linked_none'))}</li>`;
}

function refreshEstimateLabels() {
  if (!_est) return;
  renderPaymentChips();
  renderValidChips();
  refreshTermsLabel();
  renderEstimateMeta();
}

function applyEstimateToForm(est) {
  flushBoilerplateSave();
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  _est = { ...est, invoices: Array.isArray(est.invoices) ? est.invoices.map(l => ({ ...l })) : [] };
  _statusDirty = false;
  _deletedNoticeShown = false;

  applyBuyer(est.buyer || {});
  $('buyerPicker').value = buyerById(est.buyerId) ? est.buyerId : '';

  const defaultVat = defaultVatForCountry(state.seller.country);
  state.items = (est.items || []).map(it => ({
    id: it.id || crypto.randomUUID(),
    desc: nullishToString(it.desc),
    qty: itemAmount(it.qty, 1),
    unit: it.unit || 'C62',
    price: itemAmount(it.price, 0),
    vat: it.vat ?? defaultVat,
    optional: !!it.optional,
  }));
  if (state.items.length === 0) addItem({ desc: '', qty: 1, price: 0 });
  else renderItems();

  $('r_project').value = nullishToString(est.project);
  $('r_category').value = nullishToString(est.category);
  selectValue('r_currency', est.currency);
  selectValue('r_taxmode', est.mode);
  $('r_delivery').value = nullishToString(est.delivery);
  $('r_delivery_end').value = nullishToString(est.deliveryEnd);

  setInvoiceLang(est.invoiceLang || CURRENT_LANG, { reloadBoilerplate: false, persist: false });
  if (FONT_OPTIONS[est.font]) setInvoiceFont(est.font);
  if (LAYOUTS[est.layout]) setInvoiceLayout(est.layout);

  $('est_number').value = nullishToString(est.number);
  $('est_date').value = nullishToString(est.date);
  $('est_valid_until').value = nullishToString(est.validUntil);
  _paymentDays = Number.isFinite(Number(est.paymentDays)) ? Math.round(Number(est.paymentDays)) : storedDueDays();
  const deposit = isPlainObject(est.deposit) ? est.deposit : { type: 'none', value: 0 };
  selectValue('est_deposit_type', deposit.type);
  $('est_deposit_value').value = deposit.type !== 'none' && Number(deposit.value) ? String(deposit.value) : '';
  const texts = isPlainObject(est.texts) ? est.texts : {};
  $('est_intro').value = nullishToString(texts.intro);
  $('est_closing').value = nullishToString(texts.closing);
  $('est_usage_rights').value = nullishToString(texts.usageRights);
  $('est_terms').value = nullishToString(est.terms);
  $('est_attach_terms').checked = !!est.attachTerms;
  $('est_acceptance').checked = est.acceptanceBlock !== false;
  $('est_note').value = nullishToString(est.note);

  renderDepositField();
  renderPaymentChips();
  renderValidChips();
  refreshTermsLabel();
  refreshEstimateTermsState();
  renderEstimateMeta();
  updateEstimateTextBlocksDirtyUI();

  calcTotals();
  updateDeliveryPeriodUI();
  updateSummaryValues();
  updateBuyerActionUI();
  renderRecentCustomerChips();
  updateBuyerHistoryHint();
  refreshInlineValidation();
  updateEstimateFilenamePreview();
  updateBreadcrumb();
  schedulePreviewRender();

  _baselineSig = JSON.stringify(formFields());
  _persisted = !!getEstimate(_est.id);
}

export async function newEstimate({ from } = {}) {
  if (_est) await saveOpenEstimate();
  const defaults = invoiceDraftDefaults();
  const lang = I18N[defaults.invoiceLang] ? defaults.invoiceLang : CURRENT_LANG;
  const texts = estimateDefaultTexts(lang);
  const terms = getTerms(lang);
  const draft = await newEstimateDraft({
    invoiceLang: lang,
    font: defaults.font,
    layout: defaults.layout,
    currency: defaults.currency || 'EUR',
    mode: defaults.mode,
    paymentDays: storedDueDays(),
    texts: { intro: texts.intro, closing: texts.closing, usageRights: '' },
    terms,
    attachTerms: terms.trim() !== '',
    acceptanceBlock: true,
  });
  if (!draft) return false;
  if (!_est) stashInvoiceDraft();
  resetNewInvoiceConfirm();
  applyEstimateToForm(draft);
  setActiveTab('buyer');
  await showEditor('estimate', { from, tab: 'buyer', fresh: true });
  return true;
}

export async function openEstimate(id, { from, tab } = {}) {
  if (_est) await saveOpenEstimate();
  const est = getEstimate(id);
  if (!est) {
    toast(t('msg_estimate_not_found'), 'err');
    return false;
  }
  if (!_est) stashInvoiceDraft();
  resetNewInvoiceConfirm();
  applyEstimateToForm(est);
  if (tab) setActiveTab(tab);
  await showEditor('estimate', { from, tab });
  return true;
}

export async function renumberUnsavedEstimate() {
  if (!_est || getEstimate(_est.id)) return;
  const number = await suggestNextNumber('estimate');
  if (!_est || getEstimate(_est.id)) return;
  const pristine = JSON.stringify(formFields()) === _baselineSig;
  $('est_number').value = number;
  _est.number = number;
  if (pristine) _baselineSig = JSON.stringify(formFields());
  updateEstimateFilenamePreview();
  updateBreadcrumb();
  schedulePreviewRender();
}

export async function onEstimateLanguageChange(lang) {
  flushEstimateTextsSave();
  const pending = saveOpenEstimate();
  setInvoiceLang(lang, { reloadBoilerplate: false, persist: false });
  const eff = effectiveInvoiceLang();
  const defaults = estimateDefaultTexts(eff);
  $('est_intro').value = defaults.intro;
  $('est_closing').value = defaults.closing;
  $('est_terms').value = getTerms(eff);
  updateEstimateTextBlocksDirtyUI();
  refreshTermsLabel();
  refreshEstimateTermsState();
  await pending;
  scheduleEstimateSave();
  schedulePreviewRender();
}

async function convertEstimate(est, itemIds, from) {
  await requestReplaceInvoice(async () => {
    const fresh = getEstimate(est.id) || est;
    const number = await suggestNextNumber('invoice');
    const draft = estimateToInvoiceDraft(fresh, { itemIds, number });
    if (!draft) return;
    await applyInvoiceDraft(draft);
    setActiveTab('items');
    toast(t('msg_invoice_from_estimate', { number: fresh.number }), 'ok');
  }, { from });
}

function renderConvertList(est) {
  const sym = currencySymbol(est.currency || 'EUR');
  $('convertItemList').innerHTML = (est.items || []).map(it => {
    const net = round2((Number(it.qty) || 0) * (Number(it.price) || 0));
    return `<li><label class="convert-item">`
      + `<input type="checkbox" value="${esc(it.id)}"${it.optional ? '' : ' checked'}>`
      + `<span class="convert-desc">${esc(nullishToString(it.desc).trim() || '—')}</span>`
      + (it.optional ? `<span class="convert-tag">${esc(t('convert_optional_tag'))}</span>` : '')
      + `<span class="convert-amount money">${esc(fmt(net))} ${esc(sym)}</span>`
      + `</label></li>`;
  }).join('');
}

export async function startInvoiceFromEstimate(id, { from } = {}) {
  const isOpen = _est && _est.id === id;
  if (isOpen) await saveOpenEstimate({ force: !getEstimate(id) });
  const est = getEstimate(id) || (isOpen ? currentStored() : null);
  if (!est) {
    toast(t('msg_estimate_not_found'), 'err');
    return;
  }
  if (!(est.items || []).some(it => it.optional)) {
    await convertEstimate(est, null, from);
    return;
  }
  _convert = { est, from };
  renderConvertList(est);
  $('convertSheetError').hidden = true;
  openModal($('convertSheet'));
}

export function closeConvertSheet() {
  _convert = null;
  closeModal($('convertSheet'));
}

async function confirmConvertSheet() {
  if (!_convert) return;
  const ids = [...$('convertItemList').querySelectorAll('input[type="checkbox"]:checked')].map(el => el.value);
  if (ids.length === 0) {
    $('convertSheetError').hidden = false;
    $('convertItemList').querySelector('input[type="checkbox"]')?.focus();
    return;
  }
  const { est, from } = _convert;
  closeConvertSheet();
  await convertEstimate(est, ids, from);
}

function syncOpenEstimateMeta() {
  if (!_est) return;
  const stored = getEstimate(_est.id);
  if (!stored) return;
  _persisted = true;
  if (!_statusDirty) _est.status = stored.status;
  _est.invoices = stored.invoices;
  renderEstimateMeta();
}

export function setupEstimateEditor() {
  const panels = $('tabPanels');
  ['input', 'change', 'click'].forEach(type => {
    panels.addEventListener(type, () => { if (_est) scheduleEstimateSave(); });
  });

  $('estValidChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-days]');
    if (!btn || !_est) return;
    const days = parseInt(btn.dataset.days, 10);
    if (!$('est_date').value) $('est_date').value = todayLocalISO();
    $('est_valid_until').value = addDays($('est_date').value, days);
    setEstimateValidDays(days);
    renderValidChips();
    refreshInlineValidation();
    schedulePreviewRender();
  });
  ['est_date', 'est_valid_until'].forEach(id => $(id).addEventListener('input', renderValidChips));

  $('estPaymentChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-days]');
    if (!btn || !_est) return;
    _paymentDays = parseInt(btn.dataset.days, 10);
    renderPaymentChips();
    schedulePreviewRender();
  });

  $('est_deposit_type').addEventListener('change', () => {
    renderDepositField();
    calcTotals();
    if ($('est_deposit_type').value !== 'none') $('est_deposit_value').focus();
  });
  $('est_deposit_value').addEventListener('input', calcTotals);
  $('r_currency').addEventListener('change', () => { if (_est) renderDepositField(); });

  let termsBefore = '';
  const attachWhenFirstFilled = () => {
    const now = $('est_terms').value;
    if (!termsBefore.trim() && now.trim()) $('est_attach_terms').checked = true;
    termsBefore = now;
  };
  $('est_terms').addEventListener('focus', () => { termsBefore = $('est_terms').value; });
  $('est_terms').addEventListener('input', () => {
    if (!_est) return;
    attachWhenFirstFilled();
    setTerms(effectiveInvoiceLang(), $('est_terms').value);
    refreshEstimateTermsState();
  });
  $('estTermsRefresh').addEventListener('click', () => {
    if (!_est) return;
    termsBefore = $('est_terms').value;
    $('est_terms').value = getTerms(effectiveInvoiceLang());
    attachWhenFirstFilled();
    refreshEstimateTermsState();
    $('est_terms').focus();
    schedulePreviewRender();
  });

  $('est_status').addEventListener('change', () => {
    if (!_est) return;
    _est.status = $('est_status').value;
    _statusDirty = true;
    saveOpenEstimate({ force: true });
  });

  document.querySelectorAll('#langSegment button').forEach(btn => {
    btn.addEventListener('click', refreshEstimateLabels);
  });

  $('convertSheetConfirm').addEventListener('click', confirmConvertSheet);
  $('convertSheetCancel').addEventListener('click', closeConvertSheet);
  $('convertSheetClose').addEventListener('click', closeConvertSheet);
  $('convertSheet').addEventListener('click', (e) => {
    if (e.target === $('convertSheet')) closeConvertSheet();
  });
  $('convertItemList').addEventListener('change', () => {
    if ($('convertItemList').querySelector('input:checked')) $('convertSheetError').hidden = true;
  });

  onEstimatesChange(syncOpenEstimateMeta);
  window.addEventListener('pagehide', () => { saveOpenEstimate(); });
}
