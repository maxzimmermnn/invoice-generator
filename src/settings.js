import { refreshEstimateTermsState, renumberUnsavedEstimate } from './estimate-editor.js';
import { $ } from './helpers.js';
import { effectiveInvoiceLang, t } from './i18n.js';
import { closeModal, openModal } from './modals.js';
import { DEFAULT_ESTIMATE_NUMBER_PATTERN, getCounterValue, getNumberPattern, resolveNumberPattern, saveNumberPattern } from './numbering.js';
import { schedulePreviewRender } from './preview.js';
import { closeOverflowMenu } from './shell.js';
import { getTerms, setTerms, setTermsOnInvoices, termsOnInvoices } from './texts.js';
import { toast } from './toast.js';

function termsLang() {
  return $('set_terms_lang').value;
}

function loadTermsField() {
  $('set_terms').value = getTerms(termsLang());
  $('lbl_set_terms').textContent = t('f_terms', { lang: termsLang().toUpperCase() });
}

async function updateEstimatePatternPreview() {
  const pattern = $('set_est_number_pattern').value.trim() || DEFAULT_ESTIMATE_NUMBER_PATTERN;
  const counter = await getCounterValue('estimate');
  $('setEstPatternPreview').textContent = '→ ' + resolveNumberPattern(pattern, counter + 1);
}

export async function openSettingsModal() {
  const modal = $('settingsModal');
  if (!modal) return;
  const lang = effectiveInvoiceLang();
  if ([...$('set_terms_lang').options].some(o => o.value === lang)) $('set_terms_lang').value = lang;
  loadTermsField();
  $('set_terms_on_invoices').checked = termsOnInvoices();
  $('set_est_number_pattern').value = await getNumberPattern('estimate');
  await updateEstimatePatternPreview();
  openModal(modal);
}

export function closeSettingsModal() {
  const modal = $('settingsModal');
  if (!modal) return;
  closeModal(modal);
  refreshEstimateTermsState();
}

export function setupSettings() {
  $('openSettings')?.addEventListener('click', () => {
    closeOverflowMenu();
    openSettingsModal();
  });
  $('settingsClose').addEventListener('click', closeSettingsModal);
  $('settingsModal').addEventListener('click', (e) => {
    if (e.target === $('settingsModal')) closeSettingsModal();
  });
  $('set_terms_lang').addEventListener('change', loadTermsField);
  $('set_terms').addEventListener('input', () => {
    setTerms(termsLang(), $('set_terms').value);
    refreshEstimateTermsState();
    if (termsOnInvoices()) schedulePreviewRender();
  });
  $('set_terms_on_invoices').addEventListener('change', (e) => {
    setTermsOnInvoices(e.target.checked);
    schedulePreviewRender();
  });
  $('setEstPatternChips').addEventListener('click', (e) => {
    const token = e.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    const input = $('set_est_number_pattern');
    const pos = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, pos) + token + input.value.slice(pos);
    input.focus();
    input.setSelectionRange(pos + token.length, pos + token.length);
    updateEstimatePatternPreview();
  });
  $('set_est_number_pattern').addEventListener('input', updateEstimatePatternPreview);
  $('saveEstNumberPattern').addEventListener('click', async () => {
    const pattern = $('set_est_number_pattern').value.trim() || DEFAULT_ESTIMATE_NUMBER_PATTERN;
    await saveNumberPattern(pattern, 'estimate');
    $('set_est_number_pattern').value = pattern;
    await updateEstimatePatternPreview();
    await renumberUnsavedEstimate();
    toast(`${t('msg_pattern_saved')} ${pattern}`, 'ok');
  });
}
