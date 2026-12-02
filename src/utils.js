export const round2 = (n) => {
  const x = Number(n);
  if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x;
  const abs = Math.abs(x);
  const s = String(abs);
  const r = s.includes('e') ? Math.round(abs * 100) / 100 : Number(Math.round(s + 'e2') + 'e-2');
  return x < 0 ? -r : r;
};

export const fmt = (n, locale = 'de-DE') => {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0,00';
  return round2(num).toLocaleString(locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
};

export const fmtPDF = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0,00';
  const v = round2(num);
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  const int = Math.floor(abs);
  const dec = Math.round((abs - int) * 100);
  return `${sign}${int},${String(dec).padStart(2, '0')}`;
};