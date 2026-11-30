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
};
