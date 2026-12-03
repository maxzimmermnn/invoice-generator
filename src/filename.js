import { collectEstimate, isEstimateOpen } from './estimate-editor.js';
import { $, dateCompact } from './helpers.js';
import { collectInvoice } from './invoice.js';
import { ESTIMATE_FILENAME_KEY } from './state.js';
import { store } from './storage.js';

export const FILENAME_KEY = 'erechnung:filename:v1';
export const DEFAULT_ESTIMATE_FILENAME = '{nr}_{buyer}_{project}';

export function sanitizeFilename(s) {
  return String(s || '')
    .replace(/[\/\\:*?"<>|#%&{}$!'@+`=]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .trim();
}

function resolveTokens(pattern, doc, fallback) {
  const tokens = {
    '{nr}':       doc.number,
    '{project}':  doc.project,
    '{buyer}':    doc.buyer?.name,
    '{date}':     dateCompact(doc.date),
    '{category}': doc.category,
    '{seller}':   doc.seller?.name,
    '{layout}':   doc.layout,
  };
  let result = pattern || '{nr}';
  for (const [tok, val] of Object.entries(tokens)) {
    result = result.replaceAll(tok, val);
  }
  return sanitizeFilename(result) || fallback;
}

export function resolveFilenamePattern(pattern, invoice = collectInvoice()) {
  return resolveTokens(pattern, invoice, 'rechnung');
}

export function resolveEstimateFilename(pattern, estimate) {
  return resolveTokens(pattern, estimate || {}, 'estimate');
}

export function updateEstimateFilenamePreview() {
  const preview = document.getElementById('estFilenamePreview');
  if (!preview || !isEstimateOpen()) return;
  preview.textContent = resolveEstimateFilename($('est_filename').value, collectEstimate()) + '.pdf';
}

export async function loadEstimateFilenamePattern() {
  const input = document.getElementById('est_filename');
  if (!input) return;
  try {
    input.value = store.get(ESTIMATE_FILENAME_KEY) || DEFAULT_ESTIMATE_FILENAME;
  } catch (e) {
    console.warn('[erechnung] Failed to load estimate filename pattern:', e?.message || e);
  }
  updateEstimateFilenamePreview();
}

export function updateFilenamePreview() {
  const pattern = $('r_filename').value;
  const resolved = resolveFilenamePattern(pattern);
  $('filenamePreview').textContent = resolved + '.pdf';
}

export async function loadFilenamePattern() {
  try {
    const v = store.get(FILENAME_KEY);
    if (v) $('r_filename').value = migrateLegacyFilenameTokens(v);
  } catch (e) {
    console.warn('[erechnung] Failed to load filename pattern:', e?.message || e);
  }
  updateFilenamePreview();
}

export function migrateLegacyFilenameTokens(pattern) {
  return pattern
    .replaceAll('{verkäufer}', '{seller}')
    .replaceAll('{projekt}',   '{project}')
    .replaceAll('{kunde}',     '{buyer}')
    .replaceAll('{kategorie}', '{category}')
    .replaceAll('{datum}',     '{date}');
}

function debouncedPatternSave(key, inputId) {
  let timer = null;
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    store.set(key, $(inputId).value);
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 600);
  };
  return { flush, schedule };
}

function wirePatternField({ inputId, chipsId, update, save }) {
  $(chipsId).addEventListener('click', (e) => {
    const token = e.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    const input = $(inputId);
    const pos = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, pos);
    const after = input.value.slice(pos);
    input.value = before + token + after;
    input.focus();
    input.setSelectionRange(pos + token.length, pos + token.length);
    update();
    save.schedule();
  });
  window.addEventListener('pagehide', save.flush);
  $(inputId).addEventListener('input', () => {
    update();
    save.schedule();
  });
}

export function setupFilename() {
  wirePatternField({
    inputId: 'r_filename',
    chipsId: 'filenameChips',
    update: updateFilenamePreview,
    save: debouncedPatternSave(FILENAME_KEY, 'r_filename'),
  });
  wirePatternField({
    inputId: 'est_filename',
    chipsId: 'estFilenameChips',
    update: updateEstimateFilenamePreview,
    save: debouncedPatternSave(ESTIMATE_FILENAME_KEY, 'est_filename'),
  });
  ['r_number', 'r_project', 'b_name', 'r_date', 'r_category'].forEach(id => {
    $(id).addEventListener('input', updateFilenamePreview);
  });
  ['est_number', 'r_project', 'b_name', 'est_date', 'r_category'].forEach(id => {
    $(id).addEventListener('input', updateEstimateFilenamePreview);
  });
}
