import { openBackupModal } from './backup.js';
import { updateFilenamePreview } from './filename.js';
import { $, esc, normalizeVatId } from './helpers.js';
import { t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { closeModal, openModal } from './modals.js';
import { applyNextInvoiceNumber, DEFAULT_NUMBER_PATTERN, NUMBER_PATTERN_KEY, parseCounterValue, resolveNumberPattern, setCounterValue, updateSuggestNumberChipPreview } from './numbering.js';
import { setSeller, updateSellerChip } from './seller.js';
import { closeOverflowMenu } from './shell.js';
import { COUNTER_KEY, state } from './state.js';
import { store } from './storage.js';
import { toast } from './toast.js';

let onboardingStep = 0;
let obConfigured = false;
let obInitialStart = 1;
let obLowerConfirmed = false;

function renderOnboardingStep() {
  document.getElementById('obStep1').hidden = onboardingStep !== 0;
  document.getElementById('obStep2').hidden = onboardingStep !== 1;
  document.getElementById('obDot1').classList.toggle('active', onboardingStep === 0);
  document.getElementById('obDot2').classList.toggle('active', onboardingStep === 1);
  document.getElementById('obStepLabel').textContent = t(onboardingStep === 0 ? 'ob_step_1' : 'ob_step_2');
  if (onboardingStep === 1) updateObNumberPreview();
}

function hideObStartWarning() {
  obLowerConfirmed = false;
  $('obStartWarning').hidden = true;
}

export function openOnboarding() {
  onboardingStep = 0;
  const storedPattern = store.get(NUMBER_PATTERN_KEY);
  const storedCounter = store.get(COUNTER_KEY);
  const seller = state.seller || {};
  obConfigured = Boolean(storedPattern || storedCounter || seller.name);
  const prefill = { ob_company: seller.name, ob_vat: seller.vat, ob_country: seller.country, ob_iban: seller.iban };
  for (const [id, v] of Object.entries(prefill)) $(id).value = obConfigured ? (v || '') : '';
  $('ob_pattern').value = (obConfigured && storedPattern) || DEFAULT_NUMBER_PATTERN;
  obInitialStart = obConfigured ? parseCounterValue(storedCounter) + 1 : 1;
  $('ob_start').value = String(obInitialStart);
  hideObStartWarning();
  renderOnboardingStep();
  const modal = $('onboardingModal');
  openModal(modal);
}
export function closeOnboarding() {
  const modal = $('onboardingModal');
  closeModal(modal);
}

function updateObNumberPreview() {
  const pattern = ($('ob_pattern').value || '').trim() || DEFAULT_NUMBER_PATTERN;
  const start = Math.max(1, parseInt($('ob_start').value, 10) || 1);
  const host = document.getElementById('obNumberPreview');
  if (!host) return;
  host.innerHTML = [0, 1, 2]
    .map(i => `<div>${esc(resolveNumberPattern(pattern, start + i))}</div>`)
    .join('');
}

export function setupOnboarding() {
  document.getElementById('obLoadDemo').addEventListener('click', () => {
    $('ob_company').value = 'Demo Beratung GmbH';
    $('ob_vat').value = 'DE123456789';
    $('ob_country').value = 'DE';
    $('ob_iban').value = 'DE36000000000000000000';
  });
  document.getElementById('obContinue').addEventListener('click', () => {
    onboardingStep = 1;
    renderOnboardingStep();
  });
  document.getElementById('obBack').addEventListener('click', () => {
    onboardingStep = 0;
    renderOnboardingStep();
  });
  $('ob_pattern').addEventListener('input', updateObNumberPreview);
  $('ob_start').addEventListener('input', () => {
    hideObStartWarning();
    updateObNumberPreview();
  });
  document.getElementById('obTokenChips').addEventListener('click', (e) => {
    const token = e.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    $('ob_pattern').value += token;
    updateObNumberPreview();
  });
  document.getElementById('obFinish').addEventListener('click', async () => {
    const start = parseInt($('ob_start').value, 10);
    if (!Number.isFinite(start) || start < 1) {
      toast(t('msg_number_setup_start_invalid'), 'err');
      return;
    }
    const writeCounter = !obConfigured || start !== obInitialStart;
    const last = parseCounterValue(store.get(COUNTER_KEY));
    if (writeCounter && start - 1 < last && !obLowerConfirmed) {
      const warning = $('obStartWarning');
      warning.textContent = t('ob_start_lower_warning', { last: String(last), start: String(start) });
      warning.hidden = false;
      obLowerConfirmed = true;
      return;
    }
    const entered = {
      name: $('ob_company').value.trim(),
      vat: normalizeVatId($('ob_vat').value),
      country: $('ob_country').value.trim(),
      iban: $('ob_iban').value.trim(),
    };
    setSeller({ ...state.seller, ...Object.fromEntries(Object.entries(entered).filter(([, v]) => v)) });

    const pattern = ($('ob_pattern').value || '').trim() || DEFAULT_NUMBER_PATTERN;
    store.set(NUMBER_PATTERN_KEY, pattern);
    if (writeCounter) await setCounterValue(start - 1);
    $('r_number_pattern').value = pattern;
    $('r_number').value = '';
    await applyNextInvoiceNumber();
    await updateSuggestNumberChipPreview();
    updateFilenamePreview();
    updateSellerChip();
    refreshInlineValidation();
    closeOnboarding();
    toast(t('msg_setup_done'), 'ok');
  });
  document.getElementById('obImportBackup').addEventListener('click', () => {
    closeOnboarding();
    openBackupModal({ fromOnboarding: true });
  });
  document.getElementById('rerunSetup').addEventListener('click', () => {
    closeOverflowMenu();
    openOnboarding();
  });
}
