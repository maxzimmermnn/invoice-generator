import { setupBackup } from './backup.js';
import { loadBuyers, renderBuyerPicker, setupBuyers, updateBuyerHistoryHint } from './buyers.js';
import { setupChecklist } from './checklist.js';
import { IS_DESKTOP, setupDesktopShell } from './desktop.js';
import { applyDueDays, loadDueDays, loadInvoiceSettings, renderLayoutSegment, setupDetails, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { setupExport } from './export.js';
import { loadFilenamePattern, setupFilename, updateFilenamePreview } from './filename.js';
import { injectUIFontFaces } from './font-loader.js';
import { setupHelp } from './help.js';
import { $, todayLocalISO } from './helpers.js';
import { loadHistory, renderHistoryPicker, setupHistory } from './history.js';
import { applyTranslations, setupI18n, t, THEME_KEY, updateLangSegment } from './i18n.js';
import { refreshInlineValidation, setupInlineValidation } from './inline-validation.js';
import { setupInvoice } from './invoice.js';
import { addItem, setupItems } from './items.js';
import { setupLayers } from './layers.js';
import { setupModals } from './modals.js';
import { applyNextInvoiceNumber, setupNumbering, updateSuggestNumberChipPreview } from './numbering.js';
import { openOnboarding, setupOnboarding } from './onboarding.js';
import { setupPastInvoices } from './past-invoices.js';
import { loadPreviewEnabled, schedulePreviewRender, setupPreviewListeners } from './preview.js';
import { isSellerConfigured, loadSeller, setupSeller, updateSellerChip } from './seller.js';
import { applyTheme, setActiveTab, setupShell } from './shell.js';
import { state } from './state.js';
import { setupStatsView } from './stats-view.js';
import { store } from './storage.js';
import { applyPresetTextsIfEmpty, loadFootnotes, loadTextPresets, setupTextPresetUI, setupTexts } from './texts.js';
import { toast } from './toast.js';
import { loadYoY, setupYoy } from './yoy.js';

async function init() {
  injectUIFontFaces();
  applyTheme(store.get(THEME_KEY));
  updateLangSegment();
  loadInvoiceSettings();
  applyTranslations();

  $('r_date').value = todayLocalISO();
  setActiveTab('buyer');

  await Promise.all([
    loadSeller(),
    loadBuyers(),
    loadFootnotes(),
    loadTextPresets(),
    loadHistory(),
    loadYoY(),
    loadDueDays(),
    loadFilenamePattern(),
    updateSuggestNumberChipPreview(),
  ]);

  addItem({ desc: '', qty: 1, price: 0 });

  await applyNextInvoiceNumber();
  updateFilenamePreview();

  $('historyEnable').checked = state.historyEnabled;
  renderHistoryPicker();
  renderBuyerPicker();
  updateBuyerHistoryHint();

  updateSellerChip();
  applyDueDays();
  updateDeliveryPeriodUI();
  renderLayoutSegment();
  updateSummaryValues();
  setupTextPresetUI();
  applyPresetTextsIfEmpty();

  setupInlineValidation();
  refreshInlineValidation();

  if (!isSellerConfigured()) openOnboarding();

  await loadPreviewEnabled();
  setupPreviewListeners();
  schedulePreviewRender();

  if (IS_DESKTOP) setupDesktopShell();
}

setupI18n();
setupSeller();
setupExport();
setupLayers();
setupChecklist();
setupModals();
setupShell();
setupDetails();
setupOnboarding();
setupBackup();
setupHelp();
setupTexts();
setupItems();
setupHistory();
setupInvoice();
setupBuyers();
setupPastInvoices();
setupStatsView();
setupYoy();
setupNumbering();
setupFilename();
init().catch(err => {
  console.error('Init failed:', err);
  toast(t('msg_error') + ' ' + (err && err.message ? err.message : err), 'err');
});
