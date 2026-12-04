import { defaultBuyerCountry, retuneBlankBuyerCountry } from './buyers.js';
import { isEstimateOpen, onEstimateLanguageChange } from './estimate-editor.js';
import { updateFilenamePreview } from './filename.js';
import { DEFAULT_FONT_KEY, FONT_KEY, FONT_OPTIONS } from './font-loader.js';
import { $, esc, todayLocalISO } from './helpers.js';
import { formatUIDate, INVOICE_LANG, setInvoiceLang, t } from './i18n.js';
import { dueDateFor } from './invoice.js';
import { calcTotals } from './items.js';
import { DEFAULT_LAYOUT, LAYOUTS } from './layouts.js';
import { schedulePreviewRender } from './preview.js';
import { DUE_DAYS_KEY, state } from './state.js';
import { store } from './storage.js';

export const DAY_CHIP_VALUES = [14, 30, 60, 90];

export function setInvoiceFont(key) {
  state.font = FONT_OPTIONS[key] ? key : DEFAULT_FONT_KEY;
  if (!isEstimateOpen()) store.set(FONT_KEY, state.font);
  $('invoiceFontSelect').value = state.font;
  schedulePreviewRender();
}

export const LAYOUT_KEY = 'erechnung:layout:v1';

export function setInvoiceLayout(key) {
  state.layout = LAYOUTS[key] ? key : DEFAULT_LAYOUT;
  if (!isEstimateOpen()) store.set(LAYOUT_KEY, state.layout);
  renderLayoutSegment();
  updateSummaryValues();
  updateFilenamePreview();
  schedulePreviewRender();
}

export function loadInvoiceSettings() {
  const font = store.get(FONT_KEY);
  const layout = store.get(LAYOUT_KEY);
  state.font = FONT_OPTIONS[font] ? font : DEFAULT_FONT_KEY;
  state.layout = LAYOUTS[layout] ? layout : DEFAULT_LAYOUT;
  $('invoiceFontSelect').value = state.font;
  $('invoiceLangSelect').value = INVOICE_LANG || '';
}

export function storedDueDays() {
  const n = parseInt(store.get(DUE_DAYS_KEY), 10);
  return DAY_CHIP_VALUES.includes(n) ? n : 14;
}

export async function loadDueDays() {
  try {
    const v = store.get(DUE_DAYS_KEY);
    const n = parseInt(v, 10);
    if (DAY_CHIP_VALUES.includes(n)) state.dueDays = n;
  } catch (_) {}
}

export function setDueDays(n, { persist = false } = {}) {
  const days = parseInt(n, 10);
  if (!Number.isFinite(days) || days < 0) return;
  state.dueDays = days;
  if (persist && DAY_CHIP_VALUES.includes(days)) {
    try { store.set(DUE_DAYS_KEY, String(days)); } catch (_) {}
  }
  applyDueDays();
}

export function renderDayChips(host, active) {
  if (!host) return;
  const n = parseInt(active, 10);
  host.querySelectorAll('button[data-extra]').forEach(btn => {
    if (parseInt(btn.dataset.days, 10) !== n) btn.remove();
  });
  const buttons = () => [...host.querySelectorAll('button[data-days]')];
  if (Number.isFinite(n) && n >= 0 && !buttons().some(btn => parseInt(btn.dataset.days, 10) === n)) {
    const extra = document.createElement('button');
    extra.type = 'button';
    extra.dataset.days = String(n);
    extra.dataset.extra = '';
    host.insertBefore(extra, buttons().find(btn => parseInt(btn.dataset.days, 10) > n) || null);
  }
  buttons().forEach(btn => {
    btn.textContent = t('chip_days', { n: btn.dataset.days });
    const on = parseInt(btn.dataset.days, 10) === n;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
}

export function applyDueDays() {
  updateDueDateUI();
  schedulePreviewRender();
}

export function updateDueDateUI() {
  renderDayChips(document.getElementById('dueChips'), state.dueDays);
  document.querySelectorAll('#estValidChips button[data-days], #estPaymentChips button[data-days]').forEach(btn => {
    btn.textContent = t('chip_days', { n: btn.dataset.days });
  });
  const display = document.getElementById('dueDateDisplay');
  if (display) {
    const due = dueDateFor($('r_date').value);
    display.textContent = '→ ' + formatUIDate(due);
  }
}

export function updateDeliveryPeriodUI() {
  const hasEnd = Boolean($('r_delivery_end').value);
  $('r_delivery_end').hidden = !hasEnd;
  document.getElementById('deliveryArrow').hidden = !hasEnd;
  $('clearDeliveryEnd').hidden = !hasEnd;
  document.getElementById('addDeliveryEnd').hidden = hasEnd;
}

export function updateSummaryValues() {
  const cur = document.getElementById('currencySummary');
  if (cur) cur.textContent = $('r_currency').value;
  const lay = document.getElementById('layoutSummary');
  if (lay) {
    lay.textContent = (LAYOUTS[state.layout] && LAYOUTS[state.layout].label) || state.layout;
  }
}

export function renderLayoutSegment() {
  const host = document.getElementById('layoutSegment');
  if (!host) return;
  host.innerHTML = Object.entries(LAYOUTS)
    .map(([k, v]) => `<button type="button" data-layout="${esc(k)}"${k === state.layout ? ' class="active"' : ''}>${esc(v.label)}</button>`)
    .join('');
  host.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => setInvoiceLayout(btn.dataset.layout));
  });
}

export function setupDetails() {
  $('dueChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-days]');
    if (btn) setDueDays(btn.dataset.days, { persist: true });
  });
  $('r_date').addEventListener('change', applyDueDays);
  document.getElementById('addDeliveryEnd').addEventListener('click', () => {
    $('r_delivery_end').value = $('r_delivery').value || todayLocalISO();
    updateDeliveryPeriodUI();
    $('r_delivery_end').focus();
    schedulePreviewRender();
  });
  $('clearDeliveryEnd').addEventListener('click', () => {
    const el = $('r_delivery_end');
    el.value = '';
    el.defaultValue = '';
    el.dispatchEvent(new Event('change', { bubbles: true }));
    updateDeliveryPeriodUI();
  });
  document.getElementById('r_taxmode').addEventListener('change', calcTotals);
  document.getElementById('r_currency').addEventListener('change', () => {
    calcTotals();
    updateSummaryValues();
  });
  $('invoiceLangSelect').addEventListener('change', (e) => {
    const previousCountry = defaultBuyerCountry();
    if (isEstimateOpen()) onEstimateLanguageChange(e.target.value);
    else setInvoiceLang(e.target.value);
    retuneBlankBuyerCountry(previousCountry);
  });
  $('invoiceFontSelect').addEventListener('change', (e) => setInvoiceFont(e.target.value));
}
