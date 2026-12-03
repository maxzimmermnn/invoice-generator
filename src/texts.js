import { $, esc, isPlainObject, nullishToString } from './helpers.js';
import { effectiveInvoiceLang, t, tInvoice } from './i18n.js';
import { BOILERPLATE_KEY, FOOTNOTES_KEY, state, TEXTPRESETS_KEY } from './state.js';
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

export function sanitizeTextPresets(raw) {
  const out = { intro: [], paymentNote: [], footnote: [] };
  if (!isPlainObject(raw)) return null;
  for (const key of TEXT_BLOCKS) {
    const list = raw[key];
    if (!Array.isArray(list)) return null;
    out[key] = list
      .filter(p => isPlainObject(p) && typeof p.name === 'string' && typeof p.text === 'string')
      .map(p => ({ id: typeof p.id === 'string' && p.id ? p.id : presetSlug(p.name), name: p.name, text: p.text }));
    if (out[key].length === 0) return null;
  }
  return out;
}

export async function loadTextPresets() {
  let loaded = null;
  try {
    const v = store.get(TEXTPRESETS_KEY);
    if (v) {
      const parsed = JSON.parse(v);
      const presets = sanitizeTextPresets(parsed.presets);
      if (presets) {
        loaded = presets;
        if (isPlainObject(parsed.selected)) {
          for (const key of TEXT_BLOCKS) {
            if (typeof parsed.selected[key] === 'string') state.selectedPreset[key] = parsed.selected[key];
          }
        }
      }
    }
  } catch (e) { console.warn('[erechnung] Failed to load text presets:', e?.message || e); }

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
  for (const key of TEXT_BLOCKS) {
    if (!state.textPresets[key].some(p => p.id === state.selectedPreset[key])) {
      state.selectedPreset[key] = state.textPresets[key][0]?.id || '';
    }
  }
  renderTextPresetSelects();
}

export async function persistTextPresets() {
  const ok = store.set(TEXTPRESETS_KEY, JSON.stringify({
    presets: state.textPresets,
    selected: state.selectedPreset,
  }));
  if (!ok) toast(t('msg_save_failed'), 'err');
}

export function renderTextPresetSelects() {
  for (const key of TEXT_BLOCKS) {
    const sel = $('presetSelect_' + key);
    if (!sel) continue;
    sel.innerHTML = state.textPresets[key]
      .map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
      .join('');
    sel.value = state.selectedPreset[key];
    const del = $('presetDelete_' + key);
    if (del) del.hidden = state.textPresets[key].length <= 1;
    updateTextBlockDirtyUI(key);
  }
}

function selectedPresetOf(key) {
  return state.textPresets[key].find(p => p.id === state.selectedPreset[key]) || null;
}

function updateTextBlockDirtyUI(key) {
  const field = $(TEXT_BLOCK_FIELD[key]);
  const row = $('presetSaveRow_' + key);
  if (!field || !row) return;
  const preset = selectedPresetOf(key);
  const dirty = !preset || preset.text !== field.value;
  row.hidden = !dirty;
  if (!dirty) {
    const naming = $('presetNaming_' + key);
    const link = $('presetSaveLink_' + key);
    if (naming) naming.hidden = true;
    if (link) link.hidden = false;
  }
}

async function selectTextPreset(key, presetId) {
  const preset = state.textPresets[key].find(p => p.id === presetId);
  if (!preset) return;
  state.selectedPreset[key] = presetId;
  let text = preset.text;
  if (key === 'footnote' && RC_HEURISTIC.test(text) && !RC_LEGAL_PRESENT.test(text)) {
    text = tInvoice('rc_legal_text') + '\n\n' + text;
    toast(t('msg_rc_legal_added'), 'ok');
  }
  const field = $(TEXT_BLOCK_FIELD[key]);
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await persistTextPresets();
  updateTextBlockDirtyUI(key);
}

async function saveTextPresetAs(key) {
  const nameInput = $('presetName_' + key);
  const name = (nameInput?.value || '').trim();
  if (!name) return;
  const preset = { id: presetSlug(name), name, text: $(TEXT_BLOCK_FIELD[key]).value };
  state.textPresets[key].push(preset);
  state.selectedPreset[key] = preset.id;
  await persistTextPresets();
  renderTextPresetSelects();
  nameInput.value = '';
  toast(t('msg_preset_saved'), 'ok');
}

async function deleteSelectedTextPreset(key) {
  const remaining = state.textPresets[key].filter(p => p.id !== state.selectedPreset[key]);
  if (remaining.length === 0) return;
  state.textPresets[key] = remaining;
  state.selectedPreset[key] = remaining[0].id;
  const field = $(TEXT_BLOCK_FIELD[key]);
  field.value = remaining[0].text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await persistTextPresets();
  renderTextPresetSelects();
  toast(t('msg_preset_deleted'), 'ok');
}

export function setupTextPresetUI() {
  for (const key of TEXT_BLOCKS) {
    $('presetSelect_' + key)?.addEventListener('change', (e) => selectTextPreset(key, e.target.value));
    $('presetDelete_' + key)?.addEventListener('click', () => deleteSelectedTextPreset(key));
    $('presetSaveLink_' + key)?.addEventListener('click', () => {
      $('presetSaveLink_' + key).hidden = true;
      $('presetNaming_' + key).hidden = false;
      $('presetName_' + key)?.focus();
    });
    $('presetNameCancel_' + key)?.addEventListener('click', () => {
      $('presetNaming_' + key).hidden = true;
      $('presetSaveLink_' + key).hidden = false;
    });
    $('presetNameSave_' + key)?.addEventListener('click', () => saveTextPresetAs(key));
    $('presetName_' + key)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); saveTextPresetAs(key); }
    });
    $(TEXT_BLOCK_FIELD[key])?.addEventListener('input', () => updateTextBlockDirtyUI(key));
  }
}

export function applyPresetTextsIfEmpty() {
  for (const key of TEXT_BLOCKS) {
    const field = $(TEXT_BLOCK_FIELD[key]);
    if (!field || field.value.trim()) continue;
    const preset = selectedPresetOf(key);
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

export function setupTexts() {
  ['r_intro', 'r_payment_note', 'r_greeting', 'r_signature', 'r_footnote'].forEach(id => {
    $(id).addEventListener('input', scheduleBoilerplateSave);
  });
  window.addEventListener('pagehide', flushBoilerplateSave);
}

export function estimateDefaultTexts(lang) {
  const strings = I18N[lang] || I18N.en;
  return { intro: strings.est_default_intro, closing: strings.est_default_closing };
}

export async function loadEstimateTextPresets() {}

export function sanitizeEstimateTextPresets(raw) {
  return null;
}

export function setupEstimateTextPresetUI() {}

export function flushEstimateTextsSave() {}

export function boilerplateFor(lang) {
  return { intro: '', payment_note: '', greeting: '', signature: '', footnote: '' };
}

export function getTerms(lang) {
  return '';
}

export function setTerms(lang, text) {}

export function termsOnInvoices() {
  return false;
}

export function setTermsOnInvoices(on) {}
