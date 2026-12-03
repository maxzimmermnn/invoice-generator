import { clearBuyer, collectBuyer, renderRecentCustomerChips, updateBuyerActionUI, updateBuyerHistoryHint } from './buyers.js';
import { applyDueDays, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { updateFilenamePreview } from './filename.js';
import { $, todayLocalISO } from './helpers.js';
import { applyHistorySnapshot, latestExportedSnapshot } from './history.js';
import { INVOICE_LANG, t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { addItem, calcTotals } from './items.js';
import { applyNextInvoiceNumber } from './numbering.js';
import { schedulePreviewRender } from './preview.js';
import { setActiveTab } from './shell.js';
import { state } from './state.js';
import { collectBoilerplate } from './texts.js';
import { toast } from './toast.js';
import { computeTotals } from './totals.js';

export function dueDateFor(dateISO) {
  const [y, m, d] = (dateISO || todayLocalISO()).split('-').map(Number);
  const due = new Date(y, m - 1, d);
  due.setDate(due.getDate() + state.dueDays);
  return todayLocalISO(due);
}

export function collectInvoice() {
  const mode = $('r_taxmode').value;
  const date = $('r_date').value;
  const items = state.items.map(it => ({ ...it }));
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
    estimateRef: null,
    usageRights: '',
    terms: '',
  };
}

async function newInvoice() {
  clearBuyer();
  $('buyerPicker').value = '';

  state.items = [];
  addItem({ desc: '', qty: 1, price: 0 });

  $('r_project').value = '';
  $('r_category').value = '';
  $('r_note').value = '';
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
  refreshInlineValidation();
  setActiveTab('buyer');
  schedulePreviewRender();
  toast(t('msg_new_invoice'), 'ok');
}

async function duplicateLastInvoice() {
  const snap = latestExportedSnapshot();
  if (!snap) {
    toast(t('msg_duplicate_no_history'), 'err');
    return;
  }
  await applyHistorySnapshot(snap);
  setActiveTab('buyer');
  toast(t('msg_duplicated_last'), 'ok');
}

export function isInvoiceDirty() {
  if ($('b_name').value.trim() || $('b_line1').value.trim()) return true;
  if (['r_project', 'r_category', 'r_note'].some(id => $(id).value.trim())) return true;
  return !(state.items.length === 0 || (state.items.length === 1
    && !(state.items[0].desc || '').trim()
    && (Number(state.items[0].price) || 0) === 0));
}
let _discardAction = null;

function armDiscardConfirm(action) {
  _discardAction = action;
  $('newInvoice').hidden = true;
  $('newInvoiceConfirm').hidden = false;
  $('newInvoiceYes').focus();
}

export function resetNewInvoiceConfirm() {
  _discardAction = null;
  const row = document.getElementById('newInvoiceConfirm');
  if (!row || row.hidden) return false;
  row.hidden = true;
  $('newInvoice').hidden = false;
  return true;
}

export async function requestDuplicateLast({ from } = {}) {
  if (latestExportedSnapshot() && isInvoiceDirty()) {
    armDiscardConfirm(duplicateLastInvoice);
    return;
  }
  await duplicateLastInvoice();
}

export function captureInvoiceDraft() {
  return null;
}

export async function applyInvoiceDraft(draft) {}

export function invoiceDraftSummary() {
  return { number: $('r_number').value.trim(), buyerName: $('b_name').value.trim() };
}

export async function openInvoiceEditor({ from } = {}) {}

export async function requestReplaceInvoice(action, { from } = {}) {
  if (isInvoiceDirty()) { armDiscardConfirm(action); return; }
  await action();
}

export async function requestNewInvoice({ from } = {}) {
  await requestReplaceInvoice(newInvoice, { from });
}

export function currentEstimateRef() {
  return null;
}

export function clearEstimateRef() {}

export function setupInvoice() {
  $('newInvoice').addEventListener('click', () => {
    if (!isInvoiceDirty()) { newInvoice(); return; }
    armDiscardConfirm(newInvoice);
  });
  $('newInvoiceYes').addEventListener('click', async () => {
    const action = _discardAction || newInvoice;
    resetNewInvoiceConfirm();
    await action();
    $('newInvoice').focus();
  });
  $('newInvoiceNo').addEventListener('click', () => {
    resetNewInvoiceConfirm();
    $('newInvoice').focus();
  });
  $('duplicateLast').addEventListener('click', requestDuplicateLast);
}
