import { estimateStats } from './estimates.js';
import { isFiniteNum, todayLocalISO } from './helpers.js';
import { snapshotNetTax } from './stats.js';
import { round2 } from './utils.js';

function snapshotDay(s) {
  if (typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s.date)) return s.date.slice(0, 10);
  return isFiniteNum(s.ts) ? todayLocalISO(new Date(s.ts)) : '';
}

function compareCurrencies([a, na], [b, nb]) {
  if (na !== nb) return nb - na;
  if (a === 'EUR' || b === 'EUR') return a === 'EUR' ? -1 : 1;
  return a.localeCompare(b);
}

export function leadingCurrency(counts) {
  const entries = [...counts.entries()].filter(([, n]) => n > 0);
  return entries.length ? entries.sort(compareCurrencies)[0][0] : null;
}

export function computeHomeStats(history, estimates, today = todayLocalISO()) {
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const byCurrency = new Map();
  let count = 0;
  for (const s of history || []) {
    const day = snapshotDay(s);
    if (day.slice(0, 4) !== year) continue;
    const currency = s.currency || 'EUR';
    const bucket = byCurrency.get(currency) || { yearNet: 0, monthNet: 0, count: 0 };
    const { net } = snapshotNetTax(s);
    bucket.yearNet += net;
    bucket.count++;
    if (day.slice(0, 7) === month) bucket.monthNet += net;
    byCurrency.set(currency, bucket);
    count++;
  }

  const est = estimateStats(estimates || [], today) || {};
  const openByCurrency = est.openNetByCurrency || {};
  const openCurrencies = Object.keys(openByCurrency).filter(c => Number(openByCurrency[c]) > 0);

  const currency = leadingCurrency(new Map([...byCurrency].map(([c, b]) => [c, b.count])))
    || leadingCurrency(new Map(openCurrencies.map(c => [c, 1])))
    || 'EUR';
  const main = byCurrency.get(currency) || { yearNet: 0, monthNet: 0, count: 0 };
  const others = new Set([...byCurrency.keys(), ...openCurrencies]);
  others.delete(currency);

  const accepted = Number(est.accepted) || 0;
  const decided = Number(est.decided) || 0;
  return {
    currency,
    otherCurrencies: [...others].sort((a, b) => compareCurrencies([a, 0], [b, 0])),
    yearNet: round2(main.yearNet),
    monthNet: round2(main.monthNet),
    count,
    openEstimatesNet: round2(Number(openByCurrency[currency]) || 0),
    accepted,
    decided,
    acceptRate: decided > 0 ? accepted / decided : null,
  };
}
