import { onDayChange } from './day.js';
import { storedDueDays } from './details.js';
import { updateFilenamePreview } from './filename.js';
import { $, currencySymbol, esc, moneyHtml, normalizeVatId, nullishToString, parseInvoiceDate, todayLocalISO } from './helpers.js';
import { mostRecentExport, onHistoryChange } from './history.js';
import { effectiveInvoiceLang, t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { schedulePreviewRender } from './preview.js';
import { buyerReceivables } from './receivables.js';
import { BUYERS_KEY, state } from './state.js';
import { store } from './storage.js';
import { toast } from './toast.js';
import { fmt } from './utils.js';

const LANGUAGE_COUNTRY = { de: 'DE', en: 'GB', fr: 'FR' };

export function defaultBuyerCountry() {
  return mostRecentExport()?.form?.buyer?.country || LANGUAGE_COUNTRY[effectiveInvoiceLang()] || 'DE';
}

export function retuneBlankBuyerCountry(previousDefault) {
  const next = defaultBuyerCountry();
  if (next === previousDefault || $('b_country').value !== previousDefault) return;
  if ($('b_name').value.trim() || !buyerAddressEmpty()) return;
  $('b_country').value = next;
  refreshInlineValidation();
  schedulePreviewRender();
}

export function collectBuyer() {
  return {
    name: $('b_name').value.trim(),
    name2: $('b_name2').value.trim(),
    line1: $('b_line1').value.trim(),
    zip: $('b_zip').value.trim(),
    city: $('b_city').value.trim(),
    country: $('b_country').value.trim().toUpperCase(),
    vat: normalizeVatId($('b_vat').value),
    email: $('b_email').value.trim(),
    phone: $('b_phone').value.trim(),
    siret: $('b_siret').value.trim(),
    reference: $('b_reference').value.trim(),
  };
}
export function applyBuyer(b) {
  $('b_name').value = nullishToString(b.name);
  $('b_name2').value = nullishToString(b.name2);
  $('b_line1').value = nullishToString(b.line1);
  $('b_zip').value = nullishToString(b.zip);
  $('b_city').value = nullishToString(b.city);
  $('b_country').value = nullishToString(b.country, defaultBuyerCountry());
  $('b_vat').value = nullishToString(b.vat);
  $('b_email').value = nullishToString(b.email);
  $('b_phone').value = nullishToString(b.phone);
  $('b_siret').value = nullishToString(b.siret);
  $('b_reference').value = nullishToString(b.reference);
  refreshInlineValidation();
  schedulePreviewRender();
}
export function clearBuyer() {
  $('b_name').value = '';
  $('b_name2').value = '';
  $('b_line1').value = '';
  $('b_zip').value = '';
  $('b_city').value = '';
  $('b_country').value = defaultBuyerCountry();
  $('b_vat').value = '';
  $('b_email').value = '';
  $('b_phone').value = '';
  $('b_siret').value = '';
  $('b_reference').value = '';
}
export function ensureBuyerIds(buyers) {
  const seen = new Set();
  let changed = false;
  for (const b of buyers) {
    if (typeof b.id !== 'string' || !b.id || seen.has(b.id)) {
      b.id = crypto.randomUUID();
      changed = true;
    }
    seen.add(b.id);
  }
  return changed;
}
export function buyerById(id) {
  return id ? state.buyers.find(b => b.id === id) || null : null;
}
export function buyerByName(name) {
  const target = String(name || '').toLowerCase().trim();
  return target ? state.buyers.find(b => (b.name || '').toLowerCase().trim() === target) || null : null;
}
export async function loadBuyers() {
  try {
    const v = store.get(BUYERS_KEY);
    if (v) state.buyers = JSON.parse(v) || [];
  } catch (e) {
    console.warn('[erechnung] Failed to load buyers:', e?.message || e);
    state.buyers = [];
  }
  if (ensureBuyerIds(state.buyers)) await persistBuyers();
  renderBuyerPicker();
}
async function persistBuyers() {
  const ok = store.set(BUYERS_KEY, JSON.stringify(state.buyers));
  if (!ok) toast(t('msg_save_failed'), 'err');
}
export function buyersByName() {
  return state.buyers
    .slice()
    .sort((x, y) => (x.name || '').localeCompare(y.name || '', undefined, { sensitivity: 'base', numeric: true }));
}
export function renderBuyerPicker(selectedId = $('buyerPicker').value) {
  const picker = $('buyerPicker');
  picker.innerHTML = `<option value="">${esc(t('f_buyer_picker'))}</option>` +
    buyersByName()
      .map(b => `<option value="${esc(b.id)}">${esc(b.name || t('msg_buyer_unnamed'))}${b.city ? ' · ' + esc(b.city) : ''}</option>`)
      .join('');
  picker.value = buyerById(selectedId) ? selectedId : '';
  renderRecentCustomerChips();
  updateBuyerActionUI();
}

export function renderRecentCustomerChips() {
  const row = document.getElementById('recentCustomers');
  if (!row) return;
  if (state.buyers.length === 0) {
    row.innerHTML = `<span class="chip-row-empty">${esc(t('recent_customers_empty'))}</span>`;
    return;
  }
  const current = $('buyerPicker').value;
  row.innerHTML = state.buyers
    .slice(-4)
    .reverse()
    .map(b => `<button type="button" class="buyer-chip${b.id === current ? ' active' : ''}" data-id="${esc(b.id)}">${esc(b.name || t('msg_buyer_unnamed'))}</button>`)
    .join('');
  row.querySelectorAll('.buyer-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const picker = $('buyerPicker');
      picker.value = picker.value === id ? '' : id;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });
}

export function updateBuyerActionUI() {
  const picker = document.getElementById('buyerPicker');
  const saveBtn = document.getElementById('saveBuyer');
  const delBtn = document.getElementById('deleteBuyer');
  const confirmRow = document.getElementById('buyerDeleteConfirm');
  if (!picker || !saveBtn || !delBtn) return;
  const hasSelection = !!buyerById(picker.value);
  saveBtn.textContent = t(hasSelection ? 'btn_update_customer' : 'btn_save_customer');
  delBtn.hidden = !hasSelection || !confirmRow.hidden;
  if (!hasSelection && confirmRow) confirmRow.hidden = true;
}

const BUYER_MEMORY_LIMIT = 20;
export function renderBuyerNamesMemory() {
  const dl = document.getElementById('buyerNamesMemory');
  if (!dl) return;
  const seen = new Set();
  const opts = [];
  for (const s of state.history) {
    const name = (s.buyerName || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const city = (s.form && s.form.buyer && s.form.buyer.city) ? s.form.buyer.city : '';
    const label = city ? `${name} · ${city}` : name;
    opts.push(`<option value="${esc(name)}" label="${esc(label)}"></option>`);
    if (opts.length >= BUYER_MEMORY_LIMIT) break;
  }
  dl.innerHTML = opts.join('');
}

function findHistoryBuyerByName(name) {
  const target = (name || '').toLowerCase().trim();
  if (!target) return null;
  for (const s of state.history) {
    if ((s.buyerName || '').toLowerCase().trim() === target) {
      return (s.form && s.form.buyer) ? s.form.buyer : null;
    }
  }
  return null;
}

function buyerAddressEmpty() {
  return !$('b_name2').value.trim()
    && !$('b_line1').value.trim()
    && !$('b_zip').value.trim()
    && !$('b_city').value.trim()
    && !$('b_vat').value.trim()
    && !$('b_email').value.trim()
    && !$('b_phone').value.trim()
    && !$('b_siret').value.trim()
    && !$('b_reference').value.trim();
}
async function saveBuyer() {
  const data = collectBuyer();
  if (!data.name) { toast(t('msg_buyer_no_name'), 'err'); return; }
  const target = buyerById($('buyerPicker').value) || buyerByName(data.name);
  if (target) {
    Object.assign(target, data);
    toast(t('msg_buyer_updated', { name: data.name }), 'ok');
  } else {
    state.buyers.push({ id: crypto.randomUUID(), ...data });
    toast(t('msg_buyer_saved', { name: data.name }), 'ok');
  }
  await persistBuyers();
  renderBuyerPicker((target || state.buyers[state.buyers.length - 1]).id);
}
async function deleteBuyer() {
  const buyer = buyerById($('buyerPicker').value);
  if (!buyer) { toast(t('msg_buyer_no_select'), 'err'); return; }
  state.buyers = state.buyers.filter(b => b !== buyer);
  await persistBuyers();
  renderBuyerPicker();
  clearBuyer();
  toast(t('msg_deleted'), 'ok');
}

function findLastInvoiceForBuyer(buyerName) {
  if (!buyerName) return null;
  const target = buyerName.toLowerCase().trim();
  for (const s of state.history) {
    if ((s.buyerName || '').toLowerCase().trim() === target) return s;
  }
  return null;
}

export function updateBuyerHistoryHint() {
  const hint = $('buyerHistoryHint');
  if (!hint) return;
  const name = $('b_name').value.trim();
  const last = findLastInvoiceForBuyer(name);
  if (!last) { hint.textContent = ''; hint.hidden = true; return; }
  hint.hidden = false;
  let daysAgo = null;
  if (last.date) {
    const diff = Date.now() - parseInvoiceDate(last.date).getTime();
    if (Number.isFinite(diff) && diff >= 0) daysAgo = Math.floor(diff / 86400000);
  }
  const totalStr = `${fmt(last.total)} ${currencySymbol(last.currency)}`;
  const num = last.number || '—';
  let tpl;
  if (daysAgo === null) {
    tpl = t('buyer_history_hint_no_date');
  } else if (daysAgo === 0) {
    tpl = t('buyer_history_hint_today');
  } else if (daysAgo === 1) {
    tpl = t('buyer_history_hint_one_day');
  } else {
    tpl = t('buyer_history_hint_n_days');
  }
  const base = esc(tpl)
    .replace('{number}', () => esc(num))
    .replace('{days}', () => String(daysAgo))
    .replace('{total}', () => moneyHtml(totalStr));
  const recv = buyerReceivablesText(name);
  hint.innerHTML = recv ? `${base} · ${esc(recv)}` : base;
}

function buyerReceivablesText(name) {
  const { open, overdue } = buyerReceivables(state.history || [], name, todayLocalISO(), { dueDays: storedDueDays() }) || {};
  if (!(open > 0)) return '';
  const parts = [open === 1 ? t('buyer_recv_open_one') : t('buyer_recv_open', { n: String(open) })];
  if (overdue > 0) parts.push(t('buyer_recv_overdue', { n: String(overdue) }));
  return parts.join(', ');
}

export function setupBuyers() {
  onHistoryChange(updateBuyerHistoryHint);
  onDayChange(updateBuyerHistoryHint);
  $('buyerPicker').addEventListener('change', (e) => {
    const buyer = buyerById(e.target.value);
    if (buyer) applyBuyer(buyer);
    else clearBuyer();
    const confirmRow = document.getElementById('buyerDeleteConfirm');
    if (confirmRow) confirmRow.hidden = true;
    renderRecentCustomerChips();
    updateBuyerActionUI();
    updateFilenamePreview();
    updateBuyerHistoryHint();
  });
  $('saveBuyer').addEventListener('click', saveBuyer);
  $('deleteBuyer').addEventListener('click', () => {
    $('deleteBuyer').hidden = true;
    $('buyerDeleteConfirm').hidden = false;
  });
  $('buyerDeleteYes').addEventListener('click', async () => {
    $('buyerDeleteConfirm').hidden = true;
    await deleteBuyer();
  });
  $('buyerDeleteNo').addEventListener('click', () => {
    $('buyerDeleteConfirm').hidden = true;
    updateBuyerActionUI();
  });
  $('b_name').addEventListener('input', () => {
    const name = $('b_name').value.trim();
    if (name && buyerAddressEmpty()) {
      const past = findHistoryBuyerByName(name);
      if (past) {
        applyBuyer({ ...past, name });
        updateFilenamePreview();
      }
    }
    updateBuyerHistoryHint();
  });
}
