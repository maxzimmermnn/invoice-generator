import { $, esc, isPlainObject, nullishToString } from './helpers.js';
import { effectiveInvoiceLang, t, tInvoice } from './i18n.js';
import { BOILERPLATE_KEY, ESTIMATE_TEXTPRESETS_KEY, ESTIMATE_TEXTS_KEY, FOOTNOTES_KEY, state, TERMS_KEY, TERMS_ON_INVOICES_KEY, TEXTPRESETS_KEY } from './state.js';
import { store } from './storage.js';
import { I18N } from './strings.js';
import { toast } from './toast.js';

export function collectBoilerplate() {
  return {
    intro: $('r_intro').value,
    payment_note: $('r_payment_note').value,
    greeting: $('r_greeting').value,
    signature: $('r_signature').value,
    footnote: $('r_footnote').value,
  };
}

export function applyBoilerplate(b) {
  $('r_intro').value = nullishToString(b.intro);
  $('r_payment_note').value = nullishToString(b.payment_note);
  $('r_greeting').value = nullishToString(b.greeting);
  $('r_signature').value = nullishToString(b.signature);
  $('r_footnote').value = nullishToString(b.footnote);
  TEXT_BLOCKS.forEach(updateTextBlockDirtyUI);
}

export async function loadBoilerplateForLang(lang) {
  flushBoilerplateSave();
  let bMap = {};
  try {
    const raw = store.get(BOILERPLATE_KEY);
    if (raw) bMap = JSON.parse(raw) || {};
  } catch (e) {
    console.warn('[erechnung] Failed to load boilerplate:', e?.message || e);
  }
  if (bMap[lang]) {
    applyBoilerplate(bMap[lang]);
  } else {
    applyBoilerplate({});
  }
}

export const TEXT_BLOCKS = ['intro', 'paymentNote', 'footnote'];
const TEXT_BLOCK_FIELD = { intro: 'r_intro', paymentNote: 'r_payment_note', footnote: 'r_footnote' };
export const ESTIMATE_TEXT_BLOCKS = ['intro', 'closing'];

const PRESET_GROUPS = {
  invoice: {
    storageKey: TEXTPRESETS_KEY,
    blocks: TEXT_BLOCKS,
    field: TEXT_BLOCK_FIELD,
    idPrefix: 'preset',
    presetsProp: 'textPresets',
    selectedProp: 'selectedPreset',
  },
  estimate: {
    storageKey: ESTIMATE_TEXTPRESETS_KEY,
    blocks: ESTIMATE_TEXT_BLOCKS,
    field: { intro: 'est_intro', closing: 'est_closing' },
    idPrefix: 'estPreset',
    presetsProp: 'estimateTextPresets',
    selectedProp: 'estimateSelectedPreset',
  },
};

const presetEl = (g, part, key) => $(g.idPrefix + part + '_' + key);
const presetsOf = (g) => state[g.presetsProp];
const selectedOf = (g) => state[g.selectedProp];

const RC_HEURISTIC = /reverse\s*charge|autoliquidation|steuerschuldnerschaft/i;
const RC_LEGAL_PRESENT = /art\.\s*196/i;

function presetSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    + '-' + Date.now().toString(36).slice(-4);
}

const LEGACY_SMALLBIZ_NAMES = {
  'Kleinunternehmer (§19 UStG)': 'de',
  'Small business note (§19 UStG)': 'en',
  'Franchise en base (§19 UStG)': 'fr',
};

function relabelSmallbizPreset(presets) {
  let changed = false;
  for (const p of presets.footnote) {
    const lang = LEGACY_SMALLBIZ_NAMES[p.name];
    if (!lang) continue;
    const next = I18N[lang] && I18N[lang].preset_name_smallbiz;
    if (next && next !== p.name) { p.name = next; changed = true; }
  }
  return changed;
}

function defaultTextPresets() {
  return {
    intro: [
      { id: 'standard', name: t('preset_name_standard'), text: t('preset_text_intro_standard') },
      { id: 'short',    name: t('preset_name_short'),    text: t('preset_text_intro_short') },
    ],
    paymentNote: [
      { id: 'standard', name: t('preset_name_standard'), text: t('preset_text_payment_standard') },
      { id: 'net30',    name: t('preset_name_net30'),    text: t('preset_text_payment_net30') },
    ],
    footnote: [
      { id: 'none',     name: t('preset_name_none'),     text: '' },
      { id: 'smallbiz', name: t('preset_name_smallbiz'), text: t('preset_text_footnote_smallbiz') },
    ],
  };
}

function defaultEstimateTextPresets() {
  return {
    intro: [
      { id: 'standard', name: t('preset_name_standard'), text: t('est_default_intro') },
      { id: 'short',    name: t('preset_name_short'),    text: t('est_preset_text_intro_short') },
    ],
    closing: [
      { id: 'standard', name: t('preset_name_standard'),     text: t('est_default_closing') },
      { id: 'validity', name: t('est_preset_name_validity'), text: t('est_preset_text_closing_validity') },
    ],
  };
}

function sanitizePresetLists(raw, blocks) {
  if (!isPlainObject(raw)) return null;
  const out = {};
  for (const key of blocks) {
    const list = raw[key];
    if (!Array.isArray(list)) return null;
    out[key] = list
      .filter(p => isPlainObject(p) && typeof p.name === 'string' && typeof p.text === 'string')
      .map(p => ({ id: typeof p.id === 'string' && p.id ? p.id : presetSlug(p.name), name: p.name, text: p.text }));
    if (out[key].length === 0) return null;
  }
  return out;
}

export function sanitizeTextPresets(raw) {
  return sanitizePresetLists(raw, TEXT_BLOCKS);
}

export function sanitizeEstimateTextPresets(raw) {
  return sanitizePresetLists(raw, ESTIMATE_TEXT_BLOCKS);
}

function readStoredPresets(g) {
  try {
    const v = store.get(g.storageKey);
    if (!v) return null;
    const parsed = JSON.parse(v);
    const presets = sanitizePresetLists(parsed.presets, g.blocks);
    if (!presets) return null;
    if (isPlainObject(parsed.selected)) {
      for (const key of g.blocks) {
        if (typeof parsed.selected[key] === 'string') selectedOf(g)[key] = parsed.selected[key];
      }
    }
    return presets;
  } catch (e) {
    console.warn('[erechnung] Failed to load text presets:', e?.message || e);
    return null;
  }
}

function ensureSelectedPresets(g) {
  for (const key of g.blocks) {
    if (!presetsOf(g)[key].some(p => p.id === selectedOf(g)[key])) {
      selectedOf(g)[key] = presetsOf(g)[key][0]?.id || '';
    }
  }
}

export async function loadTextPresets() {
  const g = PRESET_GROUPS.invoice;
  let loaded = readStoredPresets(g);

  if (!loaded) {
    loaded = defaultTextPresets();
    try {
      const legacy = store.get(FOOTNOTES_KEY);
      const list = legacy ? JSON.parse(legacy) : [];
      if (Array.isArray(list)) {
        for (const f of list) {
          if (isPlainObject(f) && typeof f.name === 'string' && typeof f.text === 'string') {
            loaded.footnote.push({ id: presetSlug(f.name), name: f.name, text: f.text });
          }
        }
      }
    } catch (_) {}
    state.selectedPreset = { intro: 'standard', paymentNote: 'standard', footnote: 'none' };
    state.textPresets = loaded;
    await persistTextPresets();
  } else {
    state.textPresets = loaded;
    if (relabelSmallbizPreset(loaded)) await persistTextPresets();
  }
  ensureSelectedPresets(g);
  renderTextPresetSelects();
}

export async function loadEstimateTextPresets() {
  const g = PRESET_GROUPS.estimate;
  const loaded = readStoredPresets(g);
  if (loaded) {
    state.estimateTextPresets = loaded;
  } else {
    state.estimateTextPresets = defaultEstimateTextPresets();
    state.estimateSelectedPreset = { intro: 'standard', closing: 'standard' };
    await persistEstimateTextPresets();
  }
  ensureSelectedPresets(g);
  renderEstimateTextPresetSelects();
}

async function persistPresets(g) {
  const ok = store.set(g.storageKey, JSON.stringify({
    presets: presetsOf(g),
    selected: selectedOf(g),
  }));
  if (!ok) toast(t('msg_save_failed'), 'err');
}

export async function persistTextPresets() {
  await persistPresets(PRESET_GROUPS.invoice);
}

export async function persistEstimateTextPresets() {
  await persistPresets(PRESET_GROUPS.estimate);
}

function renderPresetSelects(g) {
  for (const key of g.blocks) {
    const sel = presetEl(g, 'Select', key);
    if (!sel) continue;
    sel.innerHTML = presetsOf(g)[key]
      .map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
      .join('');
    sel.value = selectedOf(g)[key];
    const del = presetEl(g, 'Delete', key);
    if (del) del.hidden = presetsOf(g)[key].length <= 1;
    updateBlockDirtyUI(g, key);
  }
}

export function renderTextPresetSelects() {
  renderPresetSelects(PRESET_GROUPS.invoice);
}

export function renderEstimateTextPresetSelects() {
  renderPresetSelects(PRESET_GROUPS.estimate);
}

function selectedPresetOf(g, key) {
  return presetsOf(g)[key].find(p => p.id === selectedOf(g)[key]) || null;
}

function updateBlockDirtyUI(g, key) {
  const field = $(g.field[key]);
  const row = presetEl(g, 'SaveRow', key);
  if (!field || !row) return;
  const preset = selectedPresetOf(g, key);
  const dirty = !preset || preset.text !== field.value;
  row.hidden = !dirty;
  if (!dirty) {
    const naming = presetEl(g, 'Naming', key);
    const link = presetEl(g, 'SaveLink', key);
    if (naming) naming.hidden = true;
    if (link) link.hidden = false;
  }
}

function updateTextBlockDirtyUI(key) {
  updateBlockDirtyUI(PRESET_GROUPS.invoice, key);
}

export function updateEstimateTextBlocksDirtyUI() {
  for (const key of ESTIMATE_TEXT_BLOCKS) updateBlockDirtyUI(PRESET_GROUPS.estimate, key);
}

async function selectPreset(g, key, presetId) {
  const preset = presetsOf(g)[key].find(p => p.id === presetId);
  if (!preset) return;
  selectedOf(g)[key] = presetId;
  let text = preset.text;
  if (g === PRESET_GROUPS.invoice && key === 'footnote' && RC_HEURISTIC.test(text) && !RC_LEGAL_PRESENT.test(text)) {
    text = tInvoice('rc_legal_text') + '\n\n' + text;
    toast(t('msg_rc_legal_added'), 'ok');
  }
  const field = $(g.field[key]);
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await persistPresets(g);
  updateBlockDirtyUI(g, key);
}

async function savePresetAs(g, key) {
  const nameInput = presetEl(g, 'Name', key);
  const name = (nameInput?.value || '').trim();
  if (!name) return;
  const preset = { id: presetSlug(name), name, text: $(g.field[key]).value };
  presetsOf(g)[key].push(preset);
  selectedOf(g)[key] = preset.id;
  await persistPresets(g);
  renderPresetSelects(g);
  nameInput.value = '';
  toast(t('msg_preset_saved'), 'ok');
}

async function deleteSelectedPreset(g, key) {
  const remaining = presetsOf(g)[key].filter(p => p.id !== selectedOf(g)[key]);
  if (remaining.length === 0) return;
  presetsOf(g)[key] = remaining;
  selectedOf(g)[key] = remaining[0].id;
  const field = $(g.field[key]);
  field.value = remaining[0].text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await persistPresets(g);
  renderPresetSelects(g);
  toast(t('msg_preset_deleted'), 'ok');
}

function setupPresetUI(g) {
  for (const key of g.blocks) {
    presetEl(g, 'Select', key)?.addEventListener('change', (e) => selectPreset(g, key, e.target.value));
    presetEl(g, 'Delete', key)?.addEventListener('click', () => deleteSelectedPreset(g, key));
    presetEl(g, 'SaveLink', key)?.addEventListener('click', () => {
      presetEl(g, 'SaveLink', key).hidden = true;
      presetEl(g, 'Naming', key).hidden = false;
      presetEl(g, 'Name', key)?.focus();
    });
    presetEl(g, 'NameCancel', key)?.addEventListener('click', () => {
      presetEl(g, 'Naming', key).hidden = true;
      presetEl(g, 'SaveLink', key).hidden = false;
    });
    presetEl(g, 'NameSave', key)?.addEventListener('click', () => savePresetAs(g, key));
    presetEl(g, 'Name', key)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); savePresetAs(g, key); }
    });
    $(g.field[key])?.addEventListener('input', () => updateBlockDirtyUI(g, key));
  }
}

export function setupTextPresetUI() {
  setupPresetUI(PRESET_GROUPS.invoice);
}

export function setupEstimateTextPresetUI() {
  setupPresetUI(PRESET_GROUPS.estimate);
}

export function applyPresetTextsIfEmpty() {
  const g = PRESET_GROUPS.invoice;
  for (const key of TEXT_BLOCKS) {
    const field = $(TEXT_BLOCK_FIELD[key]);
    if (!field || field.value.trim()) continue;
    const preset = selectedPresetOf(g, key);
    if (preset && preset.text) field.value = preset.text;
    updateTextBlockDirtyUI(key);
  }
}

export async function loadFootnotes() {
  try {
    const v = store.get(FOOTNOTES_KEY);
    if (v) state.footnotes = JSON.parse(v) || [];
  } catch (e) {
    console.warn('[erechnung] Failed to load footnotes:', e?.message || e);
    state.footnotes = [];
  }
}

let _boilerplateSaveTimer = null;
let _boilerplateSaveLang = null;

function saveBoilerplateFor(lang) {
  let bMap = {};
  try {
    const raw = store.get(BOILERPLATE_KEY);
    if (raw) bMap = JSON.parse(raw) || {};
  } catch (_) {}
  bMap[lang] = collectBoilerplate();
  store.set(BOILERPLATE_KEY, JSON.stringify(bMap));
}

export function flushBoilerplateSave() {
  if (!_boilerplateSaveTimer) return;
  clearTimeout(_boilerplateSaveTimer);
  _boilerplateSaveTimer = null;
  saveBoilerplateFor(_boilerplateSaveLang);
}

function scheduleBoilerplateSave() {
  const lang = effectiveInvoiceLang();
  if (_boilerplateSaveTimer && lang !== _boilerplateSaveLang) flushBoilerplateSave();
  if (_boilerplateSaveTimer) clearTimeout(_boilerplateSaveTimer);
  _boilerplateSaveLang = lang;
  _boilerplateSaveTimer = setTimeout(() => {
    _boilerplateSaveTimer = null;
    saveBoilerplateFor(lang);
  }, 800);
}

function readJSONMap(key) {
  try {
    const raw = store.get(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return isPlainObject(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function estimateDefaultTexts(lang) {
  const strings = I18N[lang] || I18N.en;
  const saved = readJSONMap(ESTIMATE_TEXTS_KEY)[lang];
  const pick = (k, fallback) => (isPlainObject(saved) && typeof saved[k] === 'string' ? saved[k] : fallback);
  return { intro: pick('intro', strings.est_default_intro), closing: pick('closing', strings.est_default_closing) };
}

let _estimateTextsSaveTimer = null;
let _estimateTextsSaveLang = null;

function saveEstimateTextsFor(lang) {
  const map = readJSONMap(ESTIMATE_TEXTS_KEY);
  map[lang] = { intro: $('est_intro').value, closing: $('est_closing').value };
  if (!store.set(ESTIMATE_TEXTS_KEY, JSON.stringify(map))) toast(t('msg_save_failed'), 'err');
}

export function flushEstimateTextsSave() {
  if (!_estimateTextsSaveTimer) return;
  clearTimeout(_estimateTextsSaveTimer);
  _estimateTextsSaveTimer = null;
  saveEstimateTextsFor(_estimateTextsSaveLang);
}

function scheduleEstimateTextsSave() {
  const lang = effectiveInvoiceLang();
  if (_estimateTextsSaveTimer && lang !== _estimateTextsSaveLang) flushEstimateTextsSave();
  if (_estimateTextsSaveTimer) clearTimeout(_estimateTextsSaveTimer);
  _estimateTextsSaveLang = lang;
  _estimateTextsSaveTimer = setTimeout(() => {
    _estimateTextsSaveTimer = null;
    saveEstimateTextsFor(lang);
  }, 800);
}

export function boilerplateFor(lang) {
  if (_boilerplateSaveTimer && _boilerplateSaveLang === lang) flushBoilerplateSave();
  const saved = readJSONMap(BOILERPLATE_KEY)[lang];
  const b = isPlainObject(saved) ? saved : {};
  return {
    intro: nullishToString(b.intro),
    payment_note: nullishToString(b.payment_note),
    greeting: nullishToString(b.greeting),
    signature: nullishToString(b.signature),
    footnote: nullishToString(b.footnote),
  };
}

export function getTerms(lang) {
  const text = readJSONMap(TERMS_KEY)[lang];
  return typeof text === 'string' ? text : '';
}

export function setTerms(lang, text) {
  if (!lang) return;
  const map = readJSONMap(TERMS_KEY);
  map[lang] = nullishToString(text);
  if (!store.set(TERMS_KEY, JSON.stringify(map))) toast(t('msg_save_failed'), 'err');
}

export function termsOnInvoices() {
  return store.get(TERMS_ON_INVOICES_KEY) === 'true';
}

export function setTermsOnInvoices(on) {
  if (!store.set(TERMS_ON_INVOICES_KEY, on ? 'true' : 'false')) toast(t('msg_save_failed'), 'err');
}

export function setupTexts() {
  ['r_intro', 'r_payment_note', 'r_greeting', 'r_signature', 'r_footnote'].forEach(id => {
    $(id).addEventListener('input', scheduleBoilerplateSave);
  });
  ['est_intro', 'est_closing'].forEach(id => {
    $(id)?.addEventListener('input', scheduleEstimateTextsSave);
  });
  window.addEventListener('pagehide', flushBoilerplateSave);
  window.addEventListener('pagehide', flushEstimateTextsSave);
}
