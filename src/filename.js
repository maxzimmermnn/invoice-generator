import { $, dateCompact } from './helpers.js';
import { collectInvoice } from './invoice.js';
import { store } from './storage.js';

export const FILENAME_KEY = 'erechnung:filename:v1';

export function sanitizeFilename(s) {
  return String(s || '')
    .replace(/[\/\\:*?"<>|#%&{}$!'@+`=]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .trim();
}

export function resolveFilenamePattern(pattern, invoice = collectInvoice()) {
  const tokens = {
    '{nr}':       invoice.number,
    '{project}':  invoice.project,
    '{buyer}':    invoice.buyer.name,
    '{date}':     dateCompact(invoice.date),
    '{category}': invoice.category,
    '{seller}':   invoice.seller.name,
    '{layout}':   invoice.layout,
  };
  let result = pattern || '{nr}';
  for (const [tok, val] of Object.entries(tokens)) {
    result = result.replaceAll(tok, val);
  }
  return sanitizeFilename(result) || 'rechnung';
}

export function resolveEstimateFilename(pattern, estimate) {
  return sanitizeFilename(estimate?.number) || 'estimate';
}

export function updateEstimateFilenamePreview() {}

export async function loadEstimateFilenamePattern() {}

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

let _filenameSaveTimer = null;
function flushFilenamePatternSave() {
  if (!_filenameSaveTimer) return;
  clearTimeout(_filenameSaveTimer);
  _filenameSaveTimer = null;
  store.set(FILENAME_KEY, $('r_filename').value);
}
function scheduleFilenamePatternSave() {
  if (_filenameSaveTimer) clearTimeout(_filenameSaveTimer);
  _filenameSaveTimer = setTimeout(flushFilenamePatternSave, 600);
}

export function setupFilename() {
  $('filenameChips').addEventListener('click', (e) => {
    const token = e.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    const input = $('r_filename');
    const pos = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, pos);
    const after = input.value.slice(pos);
    input.value = before + token + after;
    input.focus();
    input.setSelectionRange(pos + token.length, pos + token.length);
    updateFilenamePreview();
    scheduleFilenamePatternSave();
  });
  window.addEventListener('pagehide', flushFilenamePatternSave);
  $('r_filename').addEventListener('input', () => {
    updateFilenamePreview();
    scheduleFilenamePatternSave();
  });
  ['r_number', 'r_project', 'b_name', 'r_date', 'r_category'].forEach(id => {
    $(id).addEventListener('input', updateFilenamePreview);
  });
}
