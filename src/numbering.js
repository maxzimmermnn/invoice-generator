import { updateFilenamePreview } from './filename.js';
import { $, esc, icon } from './helpers.js';
import { t } from './i18n.js';
import { COUNTER_KEY, ESTIMATE_COUNTER_KEY, ESTIMATE_NUMBER_PATTERN_KEY } from './state.js';
import { store } from './storage.js';
import { toast } from './toast.js';
import { updateBreadcrumb } from './views.js';

export const NUMBER_PATTERN_KEY = 'erechnung:number_pattern:v1';
export const DEFAULT_NUMBER_PATTERN = '{yyyy}-{counter:5}';
export const DEFAULT_ESTIMATE_NUMBER_PATTERN = 'KV-{yyyy}-{counter:3}';

const SERIES = {
  invoice: { counterKey: COUNTER_KEY, patternKey: NUMBER_PATTERN_KEY, defaultPattern: DEFAULT_NUMBER_PATTERN },
  estimate: { counterKey: ESTIMATE_COUNTER_KEY, patternKey: ESTIMATE_NUMBER_PATTERN_KEY, defaultPattern: DEFAULT_ESTIMATE_NUMBER_PATTERN },
};

const seriesOf = (series) => SERIES[series] || SERIES.invoice;

export function parseCounterValue(stored) {
  if (!stored) return 0;
  const legacy = String(stored).match(/(\d+)\s*$/);
  if (legacy) return parseInt(legacy[1], 10);
  return parseInt(stored, 10) || 0;
}

export async function getCounterValue(series = 'invoice') {
  return parseCounterValue(store.get(seriesOf(series).counterKey));
}

export async function setCounterValue(n, series = 'invoice') {
  store.set(seriesOf(series).counterKey, String(n));
}

export async function getNumberPattern(series = 'invoice') {
  const { patternKey, defaultPattern } = seriesOf(series);
  return store.get(patternKey) || defaultPattern;
}

export function resolveNumberPattern(pattern, counterValue) {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  let result = pattern || DEFAULT_NUMBER_PATTERN;
  result = result.replace(/\{yyyy\}/g, yyyy);
  result = result.replace(/\{yy\}/g, yy);
  result = result.replace(/\{mm\}/g, mm);
  result = result.replace(/\{dd\}/g, dd);
  result = result.replace(/\{counter(?::(\d+))?\}/g, (_, pad) => {
    const width = pad ? parseInt(pad, 10) : 5;
    return String(counterValue).padStart(width, '0');
  });
  return result;
}

export function patternToCounterRegex(pattern) {
  const p = pattern || DEFAULT_NUMBER_PATTERN;
  const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let out = '';
  let i = 0;
  let hasCounter = false;
  while (i < p.length) {
    if (p[i] === '{') {
      const close = p.indexOf('}', i);
      if (close === -1) { out += escape('{'); i++; continue; }
      const tok = p.slice(i + 1, close);
      i = close + 1;
      if (tok === 'yyyy') out += '\\d{4}';
      else if (tok === 'yy' || tok === 'mm' || tok === 'dd') out += '\\d{2}';
      else if (tok === 'counter') { out += '(\\d+)'; hasCounter = true; }
      else if (tok.startsWith('counter:')) {
        const n = parseInt(tok.slice('counter:'.length), 10);
        out += Number.isFinite(n) && n > 0 ? `(\\d{${n},})` : '(\\d+)';
        hasCounter = true;
      } else {
        out += escape('{' + tok + '}');
      }
    } else {
      out += escape(p[i]);
      i++;
    }
  }
  return hasCounter ? new RegExp('^' + out + '$') : null;
}

export function highestCounterIn(numbers, pattern) {
  const re = patternToCounterRegex(pattern);
  let best = { counter: 0, number: '' };
  if (!re) return best;
  for (const n of numbers) {
    const m = String(n ?? '').trim().match(re);
    const value = m && m[1] ? parseInt(m[1], 10) : NaN;
    if (Number.isFinite(value) && value > best.counter) best = { counter: value, number: String(n).trim() };
  }
  return best;
}

export async function applyNextInvoiceNumber() {
  await fillNextInvoiceNumber();
  updateFilenamePreview();
  updateBreadcrumb();
}

export async function keepUnusedInvoiceNumber() {
  const current = $('r_number').value.trim();
  const pattern = await getNumberPattern();
  const matched = current && patternToCounterRegex(pattern)?.exec(current);
  const value = matched && matched[1] ? parseInt(matched[1], 10) : NaN;
  if (!(value > await getCounterValue())) {
    await applyNextInvoiceNumber();
    return;
  }
  $('r_number').value = resolveNumberPattern(pattern, value);
  updateFilenamePreview();
  updateBreadcrumb();
}

async function fillNextInvoiceNumber() {
  const current = $('r_number').value.trim();
  if (current) {
    const pattern = await getNumberPattern();
    const matched = patternToCounterRegex(pattern)?.exec(current);
    if (matched && matched[1]) {
      const next = Math.max(parseInt(matched[1], 10), await getCounterValue()) + 1;
      $('r_number').value = resolveNumberPattern(pattern, next);
      return;
    }
    const m = current.match(/^(.*?)(\d+)([^\d]*)$/);
    if (m) {
      const [, prefix, num, suffix] = m;
      const next = String(parseInt(num, 10) + 1).padStart(num.length, '0');
      $('r_number').value = `${prefix}${next}${suffix}`;
      return;
    }
  }
  $('r_number').value = await suggestNextNumber('invoice');
}

export async function recordNumber(num, series = 'invoice') {
  const pattern = await getNumberPattern(series);
  const re = patternToCounterRegex(pattern);
  if (!re) return;
  const m = String(num).trim().match(re);
  if (!m || !m[1]) return;
  const value = parseInt(m[1], 10);
  if (!Number.isFinite(value)) return;
  const current = await getCounterValue(series);
  if (value > current) await setCounterValue(value, series);
}

export async function recordInvoiceNumber(num) {
  return recordNumber(num, 'invoice');
}

export async function saveNumberPattern(pattern, series = 'invoice') {
  store.set(seriesOf(series).patternKey, pattern);
}

export async function suggestNextNumber(series = 'invoice') {
  const pattern = await getNumberPattern(series);
  const counter = await getCounterValue(series);
  return resolveNumberPattern(pattern, counter + 1);
}

export async function updateSuggestNumberChipPreview() {
  const pattern = ($('r_number_pattern').value || '').trim() || DEFAULT_NUMBER_PATTERN;
  const counter = await getCounterValue();
  const preview = resolveNumberPattern(pattern, counter + 1);
  $('suggestNumber').innerHTML = `${icon('rotate')}<span>${esc(preview)}</span>`;
}

export function setupNumbering() {
  $('suggestNumber').addEventListener('click', applyNextInvoiceNumber);
  $('numberPatternChips').addEventListener('click', (e) => {
    const token = e.target.closest('[data-token]')?.dataset.token;
    if (!token) return;
    const input = $('r_number_pattern');
    const pos = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, pos) + token + input.value.slice(pos);
    input.focus();
    input.setSelectionRange(pos + token.length, pos + token.length);
  });
  $('saveNumberPattern').addEventListener('click', async () => {
    const pattern = $('r_number_pattern').value.trim() || DEFAULT_NUMBER_PATTERN;
    await saveNumberPattern(pattern);
    const counter = await getCounterValue();
    $('r_number').value = resolveNumberPattern(pattern, counter + 1);
    updateSuggestNumberChipPreview();
    updateFilenamePreview();
    toast(`${t('msg_pattern_saved')} ${pattern}`, 'ok');
  });
  $('r_number_pattern').addEventListener('input', updateSuggestNumberChipPreview);
  $('numberPatternToggle').addEventListener('click', () => {
    const body = $('numberPatternBody');
    body.hidden = !body.hidden;
  });
  (async () => {
    $('r_number_pattern').value = await getNumberPattern();
  })();
}
