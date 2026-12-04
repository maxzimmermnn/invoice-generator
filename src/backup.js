import { ensureBuyerIds, renderBuyerNamesMemory, renderBuyerPicker } from './buyers.js';
import { downloadBlob, IS_DESKTOP } from './desktop.js';
import { applyDueDays, LAYOUT_KEY, setInvoiceFont, setInvoiceLayout, storedDueDays } from './details.js';
import { flushEstimateSave } from './estimate-editor.js';
import { ESTIMATE_VALID_DAY_OPTIONS, listEstimates, reloadEstimates, replaceEstimates, sanitizeEstimates, setEstimateValidDays } from './estimates.js';
import { FILENAME_KEY, loadEstimateFilenamePattern, migrateLegacyFilenameTokens, updateFilenamePreview } from './filename.js';
import { FONT_KEY, FONT_OPTIONS } from './font-loader.js';
import { $, esc, isFiniteNum, isPlainObject, normalizeVatId, nullishToString, todayLocalISO } from './helpers.js';
import { notifyHistoryChange, persistHistory, persistHistoryEnabled, sanitizeHistory, updateDuplicateLastVisibility } from './history.js';
import { effectiveInvoiceLang, INVOICE_LANG_KEY, LANG_KEY, setInvoiceLang, setLang, t, THEME_KEY } from './i18n.js';
import { openInvoiceEditor, releaseEstimate } from './invoice.js';
import { updateItemsFreshHint } from './items.js';
import { LAYOUTS } from './layouts.js';
import { closeModal, openModal } from './modals.js';
import { applyNextInvoiceNumber, getCounterValue, getNumberPattern, highestCounterIn, NUMBER_PATTERN_KEY, parseCounterValue, resolveNumberPattern, saveNumberPattern, setCounterValue, updateSuggestNumberChipPreview } from './numbering.js';
import { openOnboarding } from './onboarding.js';
import { PREVIEW_WIDTH_KEY, previewEnabled, setPreviewEnabled, setPreviewWidth } from './preview.js';
import { isPrivacyOn, setPrivacy } from './privacy.js';
import { isSellerConfigured, setSeller } from './seller.js';
import { applyTheme, closeOverflowMenu } from './shell.js';
import { BOILERPLATE_KEY, BUYERS_KEY, COUNTER_KEY, DUE_DAYS_KEY, ESTIMATE_COUNTER_KEY, ESTIMATE_FILENAME_KEY, ESTIMATE_NUMBER_PATTERN_KEY, ESTIMATE_TEXTPRESETS_KEY, ESTIMATE_TEXTS_KEY, ESTIMATE_VALID_DAYS_KEY, FOOTNOTES_KEY, state, STORAGE_KEY, TERMS_KEY, TERMS_ON_INVOICES_KEY } from './state.js';
import { store } from './storage.js';
import { I18N } from './strings.js';
import { applyBoilerplate, flushEstimateTextsSave, loadBoilerplateForLang, loadEstimateTextPresets, persistTextPresets, renderTextPresetSelects, sanitizeEstimateTextPresets, sanitizeTextPresets, setTermsOnInvoices, TEXT_BLOCKS } from './texts.js';
import { toast } from './toast.js';
import { currentView } from './views.js';
import { persistYoYData, persistYoYEnabled } from './yoy.js';

function storedJSON(key) {
  try {
    const v = store.get(key);
    return v ? JSON.parse(v) : null;
  } catch (_) {
    return null;
  }
}

function stringMap(raw) {
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string'));
}

function estimateSections() {
  const validDays = Number(store.get(ESTIMATE_VALID_DAYS_KEY));
  const termsOnInvoices = store.get(TERMS_ON_INVOICES_KEY);
  return {
    estimates: listEstimates(),
    estimate_counter: store.get(ESTIMATE_COUNTER_KEY) || null,
    estimate_number_pattern: store.get(ESTIMATE_NUMBER_PATTERN_KEY) || null,
    estimate_valid_days: ESTIMATE_VALID_DAY_OPTIONS.includes(validDays) ? validDays : null,
    estimate_texts: storedJSON(ESTIMATE_TEXTS_KEY),
    estimate_text_presets: storedJSON(ESTIMATE_TEXTPRESETS_KEY),
    estimate_filename: store.get(ESTIMATE_FILENAME_KEY) || null,
    terms: storedJSON(TERMS_KEY),
    terms_on_invoices: termsOnInvoices === null ? null : termsOnInvoices === 'true',
  };
}

async function exportData() {
  await flushEstimateSave();
  await flushEstimateTextsSave();
  const sellerJSON = store.get(STORAGE_KEY);
  const boilerplateJSON = store.get(BOILERPLATE_KEY);
  const buyersJSON = store.get(BUYERS_KEY);
  const footnotesJSON = store.get(FOOTNOTES_KEY);
  const lastInvoice = store.get(COUNTER_KEY);
  const filenamePattern = store.get(FILENAME_KEY);
  const fontKey = store.get(FONT_KEY);
  const layoutKey = store.get(LAYOUT_KEY);
  const numberPattern = store.get(NUMBER_PATTERN_KEY);
  const previewWidth = Number(store.get(PREVIEW_WIDTH_KEY));
  const payload = {
    format: 'erechnung-backup',
    version: 9,
    exported_at: new Date().toISOString(),
    seller: sellerJSON ? JSON.parse(sellerJSON) : null,
    boilerplate: boilerplateJSON ? JSON.parse(boilerplateJSON) : {},
    buyers: buyersJSON ? JSON.parse(buyersJSON) : [],
    footnotes: footnotesJSON ? JSON.parse(footnotesJSON) : [],
    last_invoice: lastInvoice || null,
    filename_pattern: filenamePattern || null,
    font: fontKey || null,
    layout: layoutKey || null,
    yoy_data: state.yoyData || {},
    yoy_enabled: state.yoyEnabled,
    history: Array.isArray(state.history) ? state.history : [],
    history_enabled: state.historyEnabled,
    number_pattern: numberPattern || null,
    lang: store.get(LANG_KEY),
    invoice_lang: store.get(INVOICE_LANG_KEY),
    theme: store.get(THEME_KEY),
    preview_enabled: previewEnabled,
    privacy_mode: isPrivacyOn(),
    text_presets: state.textPresets,
    selected_presets: state.selectedPreset,
    due_days: storedDueDays(),
    preview_width: previewWidth > 0 ? previewWidth : null,
    ...estimateSections(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const ts = todayLocalISO();
  if (!(await downloadBlob(blob, `erechnung-backup-${ts}.json`))) return;
  toast(t('msg_backup_export', { sellers: 1, buyers: payload.buyers.length, footnotes: payload.footnotes.length }), 'ok');
}

function sanitizeBackupPayload(raw) {
  const issues = [];
  const clean = { format: raw.format };
  if (isFiniteNum(raw.version)) clean.version = raw.version;
  if (raw.exported_at !== undefined) clean.exported_at = raw.exported_at;
  if (raw.seller !== undefined && raw.seller !== null) {
    if (isPlainObject(raw.seller)) clean.seller = raw.seller;
    else issues.push('seller');
  }
  if (raw.boilerplate !== undefined) {
    if (isPlainObject(raw.boilerplate)) {
      const out = {};
      for (const [lang, body] of Object.entries(raw.boilerplate)) {
        if (isPlainObject(body)) {
          out[lang] = Object.fromEntries(Object.entries(body).filter(([, v]) => typeof v === 'string'));
        }
      }
      clean.boilerplate = out;
    } else issues.push('boilerplate');
  }
  if (raw.buyers !== undefined) {
    if (Array.isArray(raw.buyers)) {
      clean.buyers = raw.buyers.filter(b => isPlainObject(b) && typeof b.name === 'string');
      if (clean.buyers.length !== raw.buyers.length) issues.push('buyers (partial)');
    } else issues.push('buyers');
  }
  if (raw.footnotes !== undefined) {
    if (Array.isArray(raw.footnotes)) {
      clean.footnotes = raw.footnotes.filter(f =>
        isPlainObject(f) && typeof f.name === 'string' && typeof f.text === 'string'
      );
      if (clean.footnotes.length !== raw.footnotes.length) issues.push('footnotes (partial)');
    } else issues.push('footnotes');
  }
  if (raw.last_invoice !== undefined && raw.last_invoice !== null) {
    if (typeof raw.last_invoice === 'string' || isFiniteNum(raw.last_invoice)) {
      clean.last_invoice = String(raw.last_invoice);
    } else issues.push('last_invoice');
  }
  if (raw.filename_pattern !== undefined && raw.filename_pattern !== null) {
    if (typeof raw.filename_pattern === 'string') clean.filename_pattern = raw.filename_pattern;
    else issues.push('filename_pattern');
  }
  if (raw.font !== undefined) clean.font = raw.font;
  if (raw.layout !== undefined) clean.layout = raw.layout;
  if (raw.yoy_data !== undefined) {
    if (isPlainObject(raw.yoy_data)) {
      const out = {};
      let droppedAny = false;
      for (const [cur, yearMap] of Object.entries(raw.yoy_data)) {
        if (!isPlainObject(yearMap)) { droppedAny = true; continue; }
        const years = {};
        for (const [yr, vals] of Object.entries(yearMap)) {
          if (Array.isArray(vals) && vals.length === 12 &&
              vals.every(v => v == null || isFiniteNum(v))) {
            years[yr] = vals.map(v => v == null ? 0 : v);
          } else {
            droppedAny = true;
          }
        }
        if (Object.keys(years).length) out[cur] = years;
      }
      clean.yoy_data = out;
      if (droppedAny) issues.push('yoy_data (partial)');
    } else issues.push('yoy_data');
  }
  if (typeof raw.yoy_enabled === 'boolean') clean.yoy_enabled = raw.yoy_enabled;
  if (raw.history !== undefined) {
    if (Array.isArray(raw.history)) {
      clean.history = sanitizeHistory(raw.history);
      if (clean.history.length !== raw.history.length) issues.push('history (partial)');
    } else issues.push('history');
  }
  if (typeof raw.history_enabled === 'boolean') clean.history_enabled = raw.history_enabled;
  if (typeof raw.preview_enabled === 'boolean') clean.preview_enabled = raw.preview_enabled;
  if (typeof raw.privacy_mode === 'boolean') clean.privacy_mode = raw.privacy_mode;
  if (isFiniteNum(raw.preview_width) && raw.preview_width > 0) clean.preview_width = raw.preview_width;
  if (raw.text_presets !== undefined) {
    const presets = sanitizeTextPresets(raw.text_presets);
    if (presets) {
      clean.text_presets = presets;
      if (isPlainObject(raw.selected_presets)) clean.selected_presets = raw.selected_presets;
    } else {
      issues.push('text_presets');
    }
  }
  if (raw.due_days !== undefined) {
    if ([14, 30, 60, 90].includes(raw.due_days)) clean.due_days = raw.due_days;
    else issues.push('due_days');
  }
  if (raw.number_pattern !== undefined && raw.number_pattern !== null) {
    if (typeof raw.number_pattern === 'string') clean.number_pattern = raw.number_pattern;
    else issues.push('number_pattern');
  }
  if (raw.lang !== undefined) clean.lang = raw.lang;
  if (raw.invoice_lang !== undefined) clean.invoice_lang = raw.invoice_lang;
  if (Object.prototype.hasOwnProperty.call(raw, 'theme')) clean.theme = raw.theme;
  sanitizeEstimateSections(raw, clean, issues);
  return { payload: clean, issues };
}

function sanitizeEstimateSections(raw, clean, issues) {
  const present = (key) => raw[key] !== undefined && raw[key] !== null;
  if (present('estimates')) {
    if (Array.isArray(raw.estimates)) {
      clean.estimates = sanitizeEstimates(raw.estimates);
      if (clean.estimates.length !== raw.estimates.length) issues.push('estimates (partial)');
    } else issues.push('estimates');
  }
  if (present('estimate_counter')) {
    if (typeof raw.estimate_counter === 'string' || isFiniteNum(raw.estimate_counter)) {
      clean.estimate_counter = String(raw.estimate_counter);
    } else issues.push('estimate_counter');
  }
  for (const key of ['estimate_number_pattern', 'estimate_filename']) {
    if (!present(key)) continue;
    if (typeof raw[key] === 'string') clean[key] = raw[key];
    else issues.push(key);
  }
  if (present('estimate_valid_days')) {
    if (ESTIMATE_VALID_DAY_OPTIONS.includes(raw.estimate_valid_days)) clean.estimate_valid_days = raw.estimate_valid_days;
    else issues.push('estimate_valid_days');
  }
  if (present('estimate_texts')) {
    if (isPlainObject(raw.estimate_texts)) {
      const out = {};
      for (const [lang, body] of Object.entries(raw.estimate_texts)) {
        if (isPlainObject(body)) out[lang] = stringMap(body);
      }
      clean.estimate_texts = out;
    } else issues.push('estimate_texts');
  }
  if (present('estimate_text_presets')) {
    const presets = isPlainObject(raw.estimate_text_presets) ? sanitizeEstimateTextPresets(raw.estimate_text_presets.presets) : null;
    if (presets) {
      const selected = raw.estimate_text_presets.selected;
      clean.estimate_text_presets = { presets, selected: isPlainObject(selected) ? stringMap(selected) : {} };
    } else issues.push('estimate_text_presets');
  }
  if (present('terms')) {
    if (isPlainObject(raw.terms)) clean.terms = stringMap(raw.terms);
    else issues.push('terms');
  }
  if (present('terms_on_invoices')) {
    if (typeof raw.terms_on_invoices === 'boolean') clean.terms_on_invoices = raw.terms_on_invoices;
    else issues.push('terms_on_invoices');
  }
}

let _pendingBackup = null;

async function lastNumberOf(counterValue, history, pattern) {
  const fromHistory = highestCounterIn((history || []).map(h => h.number), pattern);
  const counter = parseCounterValue(counterValue);
  if (fromHistory.number && fromHistory.counter >= counter) return fromHistory;
  return { counter, number: counter ? resolveNumberPattern(pattern, counter) : '' };
}

async function backupSummaryRows(payload) {
  const current = state.seller || {};
  const incoming = payload.seller || {};
  const iban = (v) => nullishToString(v).replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();
  const currentPattern = await getNumberPattern();
  const rows = [];
  if (payload.seller) {
    rows.push({ label: t('f_company'), from: current.name, to: incoming.name });
    rows.push({ label: t('f_vat_short'), from: normalizeVatId(current.vat), to: normalizeVatId(incoming.vat) });
    rows.push({ label: t('backup_label_iban'), from: iban(current.iban), to: iban(incoming.iban) });
    rows.push({ label: t('backup_label_bic'), from: nullishToString(current.bic).trim(), to: nullishToString(incoming.bic).trim() });
  }
  const lastNow = await lastNumberOf(store.get(COUNTER_KEY), state.history, currentPattern);
  const lastBackup = await lastNumberOf(payload.last_invoice, payload.history, payload.number_pattern || currentPattern);
  rows.push({
    label: t('backup_label_last_number'),
    from: lastNow.number,
    to: lastBackup.number,
    kept: lastNow.counter > lastBackup.counter,
  });
  return rows.map(({ label, from, to, kept }) => {
    const value = nullishToString(to).trim();
    const before = nullishToString(from).trim();
    if (kept) {
      return `<div>${esc(t('backup_last_number_kept', { label, value: value || '—', current: before }))}</div>`;
    }
    if (before && value !== before) {
      return `<div class="backup-diff">${esc(t('backup_change_line', { label, from: before, to: value || '—' }))}</div>`;
    }
    return `<div>${esc(t('backup_field_line', { label, value: value || '—' }))}</div>`;
  }).join('');
}

async function stageBackupImport(file) {
  const errBox = document.getElementById('backupImportError');
  const pendingBox = document.getElementById('backupPending');
  const dropLabel = document.getElementById('backupDropLabel');
  try {
    const text = await file.text();
    const raw = JSON.parse(text);
    if (!isPlainObject(raw) || raw.format !== 'erechnung-backup') {
      throw new Error(t('msg_backup_invalid'));
    }
    const { payload, issues } = sanitizeBackupPayload(raw);
    _pendingBackup = { payload, issues };
    const summary = document.getElementById('backupPendingSummary');
    if (summary) {
      const buyerCount = Array.isArray(payload.buyers) ? payload.buyers.length : 0;
      const historyCount = Array.isArray(payload.history) ? payload.history.length : 0;
      const lines = [
        t('backup_buyers_line', { n: String(buyerCount) }),
        t('backup_history_line', { n: String(historyCount) }),
      ];
      if (Array.isArray(payload.estimates)) {
        lines.push(t('backup_field_line', { label: t('home_estimates_title'), value: String(payload.estimates.length) }));
      }
      summary.innerHTML = await backupSummaryRows(payload) + lines.map(s => `<div>${esc(s)}</div>`).join('');
    }
    const warnBox = document.getElementById('backupPendingWarnings');
    if (warnBox) {
      warnBox.hidden = issues.length === 0;
      warnBox.textContent = issues.join(' · ');
    }
    if (errBox) errBox.hidden = true;
    if (pendingBox) pendingBox.hidden = false;
    if (dropLabel) dropLabel.hidden = true;
  } catch (e) {
    _pendingBackup = null;
    if (pendingBox) pendingBox.hidden = true;
    if (dropLabel) dropLabel.hidden = false;
    if (errBox) {
      errBox.textContent = t('msg_backup_failed') + ' ' + e.message;
      errBox.hidden = false;
    }
  }
}

function cancelBackupImport() {
  _pendingBackup = null;
  const pendingBox = document.getElementById('backupPending');
  const dropLabel = document.getElementById('backupDropLabel');
  const errBox = document.getElementById('backupImportError');
  if (pendingBox) pendingBox.hidden = true;
  if (dropLabel) dropLabel.hidden = false;
  if (errBox) errBox.hidden = true;
}

async function confirmBackupImport() {
  if (!_pendingBackup) return;
  const { payload, issues } = _pendingBackup;
  await applyBackupPayload(payload, issues);
  cancelBackupImport();
  updateBackupExportSummary();
}

async function applyBackupPayload(payload, issues) {
  if (currentView() === 'editor') await openInvoiceEditor();
  else await releaseEstimate();
  const before = store.snapshot('erechnung:');
  try {
    const sellerCount = payload.seller ? 1 : 0;
    const buyerCount = Array.isArray(payload.buyers) ? payload.buyers.length : 0;
    const footnoteCount = Array.isArray(payload.footnotes) ? payload.footnotes.length : 0;

    if (payload.seller) setSeller(payload.seller, { retuneItems: false });
    if (payload.boilerplate && typeof payload.boilerplate === 'object') {
      store.set(BOILERPLATE_KEY, JSON.stringify(payload.boilerplate));
      await loadBoilerplateForLang(effectiveInvoiceLang());
    } else if (payload.seller && (payload.seller.intro !== undefined || payload.seller.payment_note !== undefined)) {
      const legacyBoilerplate = {
        intro: payload.seller.intro,
        payment_note: payload.seller.payment_note,
        greeting: payload.seller.greeting,
        signature: payload.seller.signature,
        footnote: payload.seller.footnote,
      };
      store.set(BOILERPLATE_KEY, JSON.stringify({ [effectiveInvoiceLang()]: legacyBoilerplate }));
      applyBoilerplate(legacyBoilerplate);
    }
    if (Array.isArray(payload.buyers)) {
      state.buyers = payload.buyers.map(b => (b.vat === undefined ? b : { ...b, vat: normalizeVatId(b.vat) }));
      ensureBuyerIds(state.buyers);
      store.set(BUYERS_KEY, JSON.stringify(state.buyers));
      renderBuyerPicker();
    }
    if (Array.isArray(payload.footnotes)) {
      state.footnotes = payload.footnotes;
      store.set(FOOTNOTES_KEY, JSON.stringify(state.footnotes));
    }
    if (payload.text_presets) {
      state.textPresets = payload.text_presets;
      if (isPlainObject(payload.selected_presets)) {
        for (const key of TEXT_BLOCKS) {
          if (typeof payload.selected_presets[key] === 'string') {
            state.selectedPreset[key] = payload.selected_presets[key];
          }
        }
      }
      for (const key of TEXT_BLOCKS) {
        if (!state.textPresets[key].some(p => p.id === state.selectedPreset[key])) {
          state.selectedPreset[key] = state.textPresets[key][0]?.id || '';
        }
      }
      await persistTextPresets();
      renderTextPresetSelects();
    }
    if (typeof payload.due_days === 'number') {
      state.dueDays = payload.due_days;
      store.set(DUE_DAYS_KEY, String(state.dueDays));
      applyDueDays();
    }
    if (payload.filename_pattern) {
      const migrated = migrateLegacyFilenameTokens(payload.filename_pattern);
      store.set(FILENAME_KEY, migrated);
      $('r_filename').value = migrated;
      updateFilenamePreview();
    }
    if (payload.font && FONT_OPTIONS[payload.font]) setInvoiceFont(payload.font);
    if (payload.layout && LAYOUTS[payload.layout]) setInvoiceLayout(payload.layout);
    if (payload.yoy_data && typeof payload.yoy_data === 'object') {
      state.yoyData = payload.yoy_data;
      await persistYoYData();
    }
    if (typeof payload.yoy_enabled === 'boolean') {
      state.yoyEnabled = payload.yoy_enabled;
      await persistYoYEnabled();
    }
    if (Array.isArray(payload.history)) {
      state.history = payload.history;
      await persistHistory();
      renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
    }
    if (typeof payload.history_enabled === 'boolean') {
      state.historyEnabled = payload.history_enabled;
      await persistHistoryEnabled();
      const cb = document.getElementById('historyEnable');
      if (cb) cb.checked = state.historyEnabled;
    }
    if (Array.isArray(payload.history) || typeof payload.history_enabled === 'boolean') notifyHistoryChange();
    if (typeof payload.number_pattern === 'string' && payload.number_pattern) {
      store.set(NUMBER_PATTERN_KEY, payload.number_pattern);
      const inp = $('r_number_pattern');
      if (inp) inp.value = payload.number_pattern;
      await updateSuggestNumberChipPreview();
    }
    const current = await getCounterValue();
    const restored = Math.max(current, parseCounterValue(payload.last_invoice),
      highestCounterIn(state.history.map(h => h.number), await getNumberPattern()).counter);
    if (restored > current) await setCounterValue(restored);
    $('r_number').value = '';
    await applyNextInvoiceNumber();
    await updateSuggestNumberChipPreview();
    await applyEstimateSections(payload);
    if (typeof payload.lang === 'string' && I18N[payload.lang]) {
      setLang(payload.lang);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'invoice_lang')) {
      const v = payload.invoice_lang;
      setInvoiceLang((typeof v === 'string' && I18N[v]) ? v : '');
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'theme')) {
      if (payload.theme === null) {
        store.del(THEME_KEY);
        applyTheme(null);
      } else if (typeof payload.theme === 'string') {
        store.set(THEME_KEY, payload.theme);
        applyTheme(payload.theme);
      }
    }
    if (typeof payload.preview_enabled === 'boolean') {
      await setPreviewEnabled(payload.preview_enabled);
    }
    if (typeof payload.privacy_mode === 'boolean') setPrivacy(payload.privacy_mode);
    if (payload.preview_width) {
      store.set(PREVIEW_WIDTH_KEY, String(payload.preview_width));
      if (IS_DESKTOP) setPreviewWidth(payload.preview_width);
    }
    toast(t('msg_backup_import_done', { sellers: sellerCount, buyers: buyerCount, footnotes: footnoteCount }), 'ok');
    if (issues.length) {
      console.warn('[erechnung] Backup import: malformed sections were skipped or partially loaded:', issues);
    }
  } catch (e) {
    console.error(e);
    store.restore(before, 'erechnung:');
    toast(`${t('msg_backup_failed')} ${e.message}\n${t('msg_backup_rolled_back')}`, 'err');
    setTimeout(() => location.reload(), 2500);
  }
}

async function applyEstimateSections(payload) {
  const hasEstimates = Array.isArray(payload.estimates);
  const hasPattern = typeof payload.estimate_number_pattern === 'string' && payload.estimate_number_pattern;
  if (hasEstimates || hasPattern || payload.estimate_counter !== undefined || payload.estimate_valid_days !== undefined) {
    await flushEstimateSave();
    if (hasEstimates && !replaceEstimates(payload.estimates)) throw new Error(t('msg_save_failed'));
    if (hasPattern) await saveNumberPattern(payload.estimate_number_pattern, 'estimate');
    if (typeof payload.estimate_valid_days === 'number') await setEstimateValidDays(payload.estimate_valid_days);
    await reloadEstimates();
    const current = await getCounterValue('estimate');
    const restored = Math.max(current, parseCounterValue(payload.estimate_counter),
      highestCounterIn(state.estimates.map(e => e.number), await getNumberPattern('estimate')).counter);
    if (restored > current) await setCounterValue(restored, 'estimate');
  }
  if (isPlainObject(payload.estimate_texts)) {
    await flushEstimateTextsSave();
    store.set(ESTIMATE_TEXTS_KEY, JSON.stringify(payload.estimate_texts));
  }
  if (payload.estimate_text_presets) {
    store.set(ESTIMATE_TEXTPRESETS_KEY, JSON.stringify(payload.estimate_text_presets));
    await loadEstimateTextPresets();
  }
  if (typeof payload.estimate_filename === 'string' && payload.estimate_filename) {
    store.set(ESTIMATE_FILENAME_KEY, payload.estimate_filename);
    await loadEstimateFilenamePattern();
  }
  if (isPlainObject(payload.terms)) store.set(TERMS_KEY, JSON.stringify(payload.terms));
  if (typeof payload.terms_on_invoices === 'boolean') {
    store.set(TERMS_ON_INVOICES_KEY, String(payload.terms_on_invoices));
    setTermsOnInvoices(payload.terms_on_invoices);
  }
}

let backupFromOnboarding = false;

export function updateBackupExportSummary() {
  const el = document.getElementById('backupExportSummary');
  if (!el) return;
  el.textContent = t('backup_export_body', {
    buyers: String(state.buyers.length),
    history: String(state.history.length),
  });
}
export function openBackupModal({ fromOnboarding = false } = {}) {
  backupFromOnboarding = fromOnboarding;
  cancelBackupImport();
  updateBackupExportSummary();
  const modal = $('backupModal');
  openModal(modal);
}
export function closeBackupModal() {
  const modal = $('backupModal');
  closeModal(modal);
  if (backupFromOnboarding) {
    backupFromOnboarding = false;
    if (!isSellerConfigured()) openOnboarding();
  }
}

export function setupBackup() {
  document.getElementById('openBackup').addEventListener('click', () => {
    closeOverflowMenu();
    openBackupModal();
  });
  document.getElementById('backupClose').addEventListener('click', closeBackupModal);
  $('backupModal').addEventListener('click', (e) => {
    if (e.target === $('backupModal')) closeBackupModal();
  });
  $('btnExport').addEventListener('click', exportData);
  $('importFile').addEventListener('change', (e) => {
    if (e.target.files[0]) {
      stageBackupImport(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.getElementById('backupCancelImport').addEventListener('click', cancelBackupImport);
  document.getElementById('backupConfirmImport').addEventListener('click', confirmBackupImport);
}
