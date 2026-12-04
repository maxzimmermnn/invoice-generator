import { setupBackup } from './backup.js';
import { loadBuyers, renderBuyerPicker, setupBuyers, updateBuyerHistoryHint } from './buyers.js';
import { setupChecklist } from './checklist.js';
import { setupDay } from './day.js';
import { IS_DESKTOP, setupDesktopShell } from './desktop.js';
import { applyDueDays, loadDueDays, loadInvoiceSettings, renderLayoutSegment, setupDetails, updateDeliveryPeriodUI, updateSummaryValues } from './details.js';
import { setupEstimateEditor } from './estimate-editor.js';
import { loadEstimates, setupEstimates } from './estimates.js';
import { setupExport } from './export.js';
import { loadEstimateFilenamePattern, loadFilenamePattern, setupFilename, updateFilenamePreview } from './filename.js';
import { injectUIFontFaces } from './font-loader.js';
import { setupHelp } from './help.js';
import { $, todayLocalISO } from './helpers.js';
import { loadHistory, renderHistoryPicker, setupHistory } from './history.js';
import { setupHome } from './home.js';
import { applyTranslations, setupI18n, t, THEME_KEY, updateLangSegment } from './i18n.js';
import { refreshInlineValidation, setupInlineValidation } from './inline-validation.js';
import { applyNewInvoiceDefaults, setupInvoice } from './invoice.js';
import { addItem, setupItems } from './items.js';
import { setupLayers } from './layers.js';
import { setupModals } from './modals.js';
import { applyNextInvoiceNumber, setupNumbering, updateSuggestNumberChipPreview } from './numbering.js';
import { openOnboarding, setupOnboarding } from './onboarding.js';
import { setupPastInvoices } from './past-invoices.js';
import { setupReceivables } from './receivables-view.js';
import { loadPreviewEnabled, schedulePreviewRender, setupPreviewListeners } from './preview.js';
import { setupPrivacy } from './privacy.js';
import { isSellerConfigured, loadSeller, setupSeller, updateSellerChip } from './seller.js';
import { setupSettings } from './settings.js';
import { applyTheme, setActiveTab, setupShell } from './shell.js';
import { state } from './state.js';
import { setupStatsView } from './stats-view.js';
import { store } from './storage.js';
import { applyPresetTextsIfEmpty, loadEstimateTextPresets, loadFootnotes, loadTextPresets, setupEstimateTextPresetUI, setupTextPresetUI, setupTexts } from './texts.js';
import { toast } from './toast.js';
import { setupViews, showHome } from './views.js';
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
    loadEstimates(),
    loadEstimateTextPresets(),
    loadEstimateFilenamePattern(),
    loadYoY(),
    loadDueDays(),
    loadFilenamePattern(),
    updateSuggestNumberChipPreview(),
  ]);

  applyNewInvoiceDefaults();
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
  setupEstimateTextPresetUI();
  applyPresetTextsIfEmpty();

  setupInlineValidation();
  refreshInlineValidation();

  await showHome();
  if (!isSellerConfigured()) openOnboarding();

  await loadPreviewEnabled();
  setupPreviewListeners();
  schedulePreviewRender();

  if (IS_DESKTOP) setupDesktopShell();
}

setupI18n();
setupDay();
setupSeller();
setupExport();
setupLayers();
setupChecklist();
setupModals();
setupShell();
setupPrivacy();
setupViews();
setupDetails();
setupOnboarding();
setupBackup();
setupSettings();
setupHelp();
setupTexts();
setupItems();
setupHistory();
setupEstimates();
setupInvoice();
setupEstimateEditor();
setupBuyers();
setupPastInvoices();
setupStatsView();
setupYoy();
setupNumbering();
setupFilename();
setupReceivables();
setupHome();
init().catch(err => {
  console.error('Init failed:', err);
  toast(t('msg_error') + ' ' + (err && err.message ? err.message : err), 'err');
});
