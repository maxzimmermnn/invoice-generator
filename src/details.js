import { updateFilenamePreview } from './filename.js';
import { DEFAULT_FONT_KEY, FONT_KEY, FONT_OPTIONS } from './font-loader.js';
import { $, esc, parseInvoiceDate, todayLocalISO } from './helpers.js';
import { CURRENT_LANG, INVOICE_LANG, setInvoiceLang, t } from './i18n.js';
import { dueDateFor } from './invoice.js';
import { calcTotals } from './items.js';
import { DEFAULT_LAYOUT, LAYOUTS } from './layouts.js';
import { schedulePreviewRender } from './preview.js';
import { DUE_DAYS_KEY, state } from './state.js';
import { store } from './storage.js';

export function setInvoiceFont(key) {
  state.font = FONT_OPTIONS[key] ? key : DEFAULT_FONT_KEY;
  store.set(FONT_KEY, state.font);
  $('invoiceFontSelect').value = state.font;
  schedulePreviewRender();
}

export const LAYOUT_KEY = 'erechnung:layout:v1';

export function setInvoiceLayout(key) {
  state.layout = LAYOUTS[key] ? key : DEFAULT_LAYOUT;
  store.set(LAYOUT_KEY, state.layout);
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

export async function loadDueDays() {
  try {
    const v = store.get(DUE_DAYS_KEY);
    const n = parseInt(v, 10);
    if ([14, 30, 60, 90].includes(n)) state.dueDays = n;
  } catch (_) {}
}

export function setDueDays(n, { persist = false } = {}) {}

export function applyDueDays() {
  updateDueDateUI();
  schedulePreviewRender();
}

export function updateDueDateUI() {
  document.querySelectorAll('#dueChips button').forEach(btn => {
    btn.textContent = t('chip_days', { n: btn.dataset.days });
    btn.classList.toggle('active', parseInt(btn.dataset.days, 10) === state.dueDays);
  });
  const display = document.getElementById('dueDateDisplay');
  if (display) {
    const due = dueDateFor($('r_date').value);
    display.textContent = '→ ' + parseInvoiceDate(due).toLocaleDateString(CURRENT_LANG);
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
  document.querySelectorAll('#dueChips button').forEach(btn => {
    btn.addEventListener('click', async () => {
      state.dueDays = parseInt(btn.dataset.days, 10);
      try { store.set(DUE_DAYS_KEY, String(state.dueDays)); } catch (_) {}
      applyDueDays();
    });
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
  $('invoiceLangSelect').addEventListener('change', (e) => setInvoiceLang(e.target.value));
  $('invoiceFontSelect').addEventListener('change', (e) => setInvoiceFont(e.target.value));
}
