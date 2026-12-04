import { updateBackupExportSummary } from './backup.js';
import { defaultBuyerCountry, renderBuyerPicker, retuneBlankBuyerCountry, updateBuyerActionUI, updateBuyerHistoryHint } from './buyers.js';
import { updateDueDateUI } from './details.js';
import { updateFilenamePreview } from './filename.js';
import { renderHelpTopics } from './help.js';
import { parseInvoiceDate } from './helpers.js';
import { renderHistoryPicker, updateHistoryCountLabel } from './history.js';
import { refreshInlineValidation } from './inline-validation.js';
import { calcTotals, renderItems } from './items.js';
import { updateSuggestNumberChipPreview } from './numbering.js';
import { updateSellerChip } from './seller.js';
import { store } from './storage.js';
import { I18N } from './strings.js';
import { loadBoilerplateForLang, renderTextPresetSelects } from './texts.js';

export const LANG_KEY = 'erechnung:lang:v1';
export const INVOICE_LANG_KEY = 'erechnung:invoice_lang:v1';
export const THEME_KEY = 'erechnung:theme:v1';

function migrateLocalStorageKey(oldKey, newKey, transform) {
  try {
    if (localStorage.getItem(newKey) !== null) return;
    const v = localStorage.getItem(oldKey);
    if (v === null) return;
    const next = transform ? transform(v) : v;
    if (next !== null && next !== undefined) localStorage.setItem(newKey, next);
    localStorage.removeItem(oldKey);
  } catch (_) { }
}

export let CURRENT_LANG = 'en';
export let INVOICE_LANG = null;

function detectLang() {
  const saved = store.get(LANG_KEY);
  if (saved && I18N[saved]) return saved;
  const nav = (navigator.language || 'de').slice(0, 2);
  return I18N[nav] ? nav : 'en';
}

function detectInvoiceLang() {
  const saved = store.get(INVOICE_LANG_KEY);
  if (saved && I18N[saved]) return saved;
  return null;
}

export function effectiveInvoiceLang() {
  return INVOICE_LANG || CURRENT_LANG;
}

const UI_DATE_LOCALES = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR' };

export function formatUIDate(iso) {
  if (!iso) return '';
  const d = parseInvoiceDate(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(UI_DATE_LOCALES[CURRENT_LANG] || CURRENT_LANG, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function t(key, vars) {
  let s = (I18N[CURRENT_LANG] && I18N[CURRENT_LANG][key]) || I18N.en[key] || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

export function tInvoice(key, vars) {
  return tInvoiceIn('', key, vars);
}

export function tInvoiceIn(lang, key, vars) {
  lang = I18N[lang] ? lang : effectiveInvoiceLang();
  let s = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

export function applyTranslations(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  scope.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
  });
  scope.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label')));
  });
  if (root) return;
  const titleEl = document.querySelector('title');
  if (titleEl) titleEl.textContent = t('title');
  document.documentElement.lang = CURRENT_LANG;
  calcTotals();
  renderBuyerPicker();
  renderTextPresetSelects();
  renderHistoryPicker();
  updateBuyerHistoryHint();
  renderItems();
  updateFilenamePreview();
  updateBuyerActionUI();
  updateSellerChip();
  updateDueDateUI();
  updateHistoryCountLabel();
  updateBackupExportSummary();
  renderHelpTopics();
  updateSuggestNumberChipPreview();
}

export function setLang(lang) {
  if (!I18N[lang]) lang = 'en';
  const previousCountry = defaultBuyerCountry();
  CURRENT_LANG = lang;
  store.set(LANG_KEY, lang);
  applyTranslations();
  updateLangSegment();
  retuneBlankBuyerCountry(previousCountry);
  refreshInlineValidation();
  if (!INVOICE_LANG) {
    loadBoilerplateForLang(lang);
  }
}

export function setInvoiceLang(lang, { reloadBoilerplate = true, persist = true } = {}) {
  INVOICE_LANG = lang && I18N[lang] ? lang : null;
  if (persist && INVOICE_LANG) store.set(INVOICE_LANG_KEY, INVOICE_LANG);
  else if (persist) store.del(INVOICE_LANG_KEY);
  const select = document.getElementById('invoiceLangSelect');
  if (select) select.value = INVOICE_LANG || '';
  if (reloadBoilerplate) {
    loadBoilerplateForLang(effectiveInvoiceLang());
  }
}

export function updateLangSegment() {
  document.querySelectorAll('#langSegment button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === CURRENT_LANG);
  });
}

export function setupI18n() {
  migrateLocalStorageKey('erechnung:lang', LANG_KEY);
  migrateLocalStorageKey('erechnung:invoice_lang', INVOICE_LANG_KEY);
  migrateLocalStorageKey('erechnung:theme', THEME_KEY);
  CURRENT_LANG = detectLang();
  INVOICE_LANG = detectInvoiceLang();
  document.querySelectorAll('#langSegment button').forEach(btn => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.lang);
      updateLangSegment();
    });
  });
}
