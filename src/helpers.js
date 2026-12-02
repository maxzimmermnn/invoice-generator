export const $ = (id) => document.getElementById(id);
export const nullishToString = (value, fallback = '') => (value === undefined || value === null) ? fallback : String(value);
export const esc = (s) => nullishToString(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
export const xmlEsc = (s) => esc(nullishToString(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''));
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
export function parseMoneyInput(s) {
  const clean = String(s || '').trim().replace(/[^\d.,\-]/g, '');
  if (!clean) return 0;
  const lastDot = clean.lastIndexOf('.');
  const lastComma = clean.lastIndexOf(',');
  const lastSep = Math.max(lastDot, lastComma);
  if (lastSep === -1) return parseFloat(clean) || 0;
  const sepChar = clean[lastSep];
  const decPart = clean.slice(lastSep + 1);
  const intPart = clean.slice(0, lastSep);
  const otherSep = sepChar === '.' ? ',' : '.';
  const onlyOneSeparator = intPart.indexOf(sepChar) === -1 && intPart.indexOf(otherSep) === -1;
  if (onlyOneSeparator && /^\d{3}$/.test(decPart)) {
    return parseFloat(intPart + decPart) || 0;
  }
  return parseFloat(intPart.replace(/[.,]/g, '') + '.' + decPart) || 0;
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
