export const STORAGE_KEY = 'erechnung:seller:v1';
export const BOILERPLATE_KEY = 'erechnung:boilerplate:v1';
export const BUYERS_KEY = 'erechnung:buyers:v1';
export const COUNTER_KEY = 'erechnung:last_invoice:v1';
export const FOOTNOTES_KEY = 'erechnung:footnotes:v1';
export const HISTORY_KEY = 'erechnung:history:v1';
export const HISTORY_ENABLED_KEY = 'erechnung:history_enabled:v1';
export const HISTORY_LIMIT = 1000;
export const YOY_ENABLED_KEY = 'erechnung:yoy_enabled:v1';
export const YOY_DATA_KEY = 'erechnung:yoy:v1';
export const TEXTPRESETS_KEY = 'erechnung:textpresets:v1';
export const DUE_DAYS_KEY = 'erechnung:due_days:v1';
export const ESTIMATES_KEY = 'erechnung:estimates:v1';
export const ESTIMATE_COUNTER_KEY = 'erechnung:estimate_counter:v1';
export const ESTIMATE_NUMBER_PATTERN_KEY = 'erechnung:estimate_number_pattern:v1';
export const ESTIMATE_VALID_DAYS_KEY = 'erechnung:estimate_valid_days:v1';
export const ESTIMATE_TEXTS_KEY = 'erechnung:estimate_texts:v1';
export const ESTIMATE_TEXTPRESETS_KEY = 'erechnung:estimate_textpresets:v1';
export const ESTIMATE_FILENAME_KEY = 'erechnung:estimate_filename:v1';
export const TERMS_KEY = 'erechnung:terms:v1';
export const TERMS_ON_INVOICES_KEY = 'erechnung:terms_on_invoices:v1';

export const state = {
  items: [],
  pdfFile: null,
  buyers: [],
  footnotes: [],
  textPresets: { intro: [], paymentNote: [], footnote: [] },
  selectedPreset: { intro: '', paymentNote: '', footnote: '' },
  dueDays: 14,
  history: [],
  historyEnabled: true,
  yoyEnabled: false,
  yoyData: {},
  font: null,
  layout: null,
  seller: null,
  estimates: [],
  estimateValidDays: 30,
  estimateTextPresets: { intro: [], closing: [] },
  estimateSelectedPreset: { intro: '', closing: '' },
};
