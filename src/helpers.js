export const $ = (id) => document.getElementById(id);
export const icon = (name) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
export const nullishToString = (value, fallback = '') => (value === undefined || value === null) ? fallback : String(value);
export const esc = (s) => nullishToString(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
export const moneyHtml = (text) => `<span class="money">${esc(text)}</span>`;
export const xmlEsc = (s) => esc(nullishToString(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''));
export const pdfText = (text) => nullishToString(text).replace(/[\t\u202F\u2009]/g, ' ').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
export const normalizeVatId = (v) => nullishToString(v).replace(/\s+/g, '').toUpperCase();
export const dateCompact = (iso) => iso ? iso.replace(/-/g, '') : '';
export function parseInvoiceDate(iso) {
  if (!iso) return new Date(NaN);
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return new Date(iso);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
export function todayLocalISO(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseLocaleNumber(raw, threeDigitGrouping) {
  let s = nullishToString(raw).replace(/[\s\u00A0\u202F]/g, '').replace(/[€$£¥]|EUR|USD|GBP|CHF/gi, '');
  if (!/^[-+]?[\d.,]*\d[\d.,]*$/.test(s)) return NaN;
  const negative = s.startsWith('-');
  s = s.replace(/^[-+]/, '');
  const dots = s.split('.').length - 1;
  const commas = s.split(',').length - 1;
  let decimal = '';
  if (dots && commas) {
    decimal = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    if ((decimal === '.' ? dots : commas) > 1) return NaN;
  } else if (dots + commas === 1) {
    const sep = dots ? '.' : ',';
    const [int, frac] = s.split(sep);
    const grouping = threeDigitGrouping && frac.length === 3 && !/^0*$/.test(int);
    decimal = grouping ? '' : sep;
  }
  const [int, frac = ''] = decimal ? s.split(decimal) : [s];
  const n = Number(`${int.replace(/[.,]/g, '') || '0'}.${frac || '0'}`);
  return Number.isFinite(n) ? (negative ? -n : n) : NaN;
}
export const parseMoney = (raw) => parseLocaleNumber(raw, true);
export const parseQuantity = (raw) => parseLocaleNumber(raw, false);
export function parseMoneyInput(s) {
  const n = parseMoney(s);
  return Number.isFinite(n) ? n : 0;
}
export const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);
export function isValidIBAN(s) {
  const iban = String(s || '').replace(/\s+/g, '').toUpperCase();
  if (iban.length < 15 || iban.length > 34) return false;
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const c = rearranged.charCodeAt(i);
    const digits = c >= 65 ? String(c - 55) : String.fromCharCode(c);
    for (let j = 0; j < digits.length; j++) {
      remainder = (remainder * 10 + (digits.charCodeAt(j) - 48)) % 97;
    }
  }
  return remainder === 1;
}

const CURRENCY_SYMBOLS = Object.freeze({
  EUR: '€', USD: '$', GBP: '£', CHF: 'CHF',
});
export function currencySymbol(code) {
  return CURRENCY_SYMBOLS[code] || code || '';
}
