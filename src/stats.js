import { isFiniteNum, parseInvoiceDate } from './helpers.js';
import { CURRENT_LANG } from './i18n.js';
import { state } from './state.js';
import { computeTotals } from './totals.js';
import { round2 } from './utils.js';

export function filterByPeriod(snapshots, period) {
  if (period === 'all') return snapshots.slice();
  if (period === 'last_year') {
    const yr = new Date().getFullYear() - 1;
    return snapshots.filter(s => {
      const ts = s.date ? parseInvoiceDate(s.date).getTime() : s.ts;
      if (!Number.isFinite(ts)) return false;
      return new Date(ts).getFullYear() === yr;
    });
  }
  const now = new Date();
  let cutoff;
  if (period === 'last_month') {
    cutoff = now.getTime() - 30 * 86400000;
  } else if (period === 'last3') {
    cutoff = new Date(now.getFullYear(), now.getMonth() - 2, 1).getTime();
  } else if (period === 'last6') {
    cutoff = new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime();
  } else if (period === 'ytd') {
    cutoff = new Date(now.getFullYear(), 0, 1).getTime();
  } else if (period === 'last12') {
    cutoff = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
  } else {
    return snapshots.slice();
  }
  return snapshots.filter(s => {
    const ts = s.date ? parseInvoiceDate(s.date).getTime() : s.ts;
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

export function groupByCurrency(snapshots) {
  const m = new Map();
  for (const s of snapshots) {
    const c = s.currency || 'EUR';
    if (!m.has(c)) m.set(c, []);
    m.get(c).push(s);
  }
  return m;
}

export function snapshotNetTax(s) {
  if (isFiniteNum(s.net) && isFiniteNum(s.tax)) return { net: s.net, tax: s.tax };
  const items = s.form && Array.isArray(s.form.items) ? s.form.items : [];
  if (items.length === 0) return { net: round2(Number(s.total) || 0), tax: 0 };
  const { net, tax } = computeTotals(items, (s.form && s.form.taxmode) || 'S');
  return { net, tax };
}

export function computeKPIs(snapshots) {
  let total = 0, net = 0, tax = 0;
  for (const s of snapshots) {
    total += Number(s.total) || 0;
    const nt = snapshotNetTax(s);
    net += nt.net;
    tax += nt.tax;
  }
  const count = snapshots.length;
  const avg = count > 0 ? total / count : 0;
  return {
    total: round2(total),
    net: round2(net),
    tax: round2(tax),
    count,
    avg: round2(avg),
  };
}

export function periodWindow(period, yearShift = 0) {
  const now = new Date();
  const yr = now.getFullYear() - yearShift;
  if (period === 'all') return null;
  if (period === 'last_year') {
    const targetYr = now.getFullYear() - 1 - yearShift;
    const start = new Date(targetYr, 0, 1).getTime();
    const end = new Date(targetYr, 11, 31, 23, 59, 59, 999).getTime();
    return [start, end];
  }
  if (period === 'ytd') {
    const start = new Date(yr, 0, 1).getTime();
    let until;
    if (yearShift === 0) until = now.getTime();
    else until = new Date(yr, now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    return [start, until];
  }
  if (period === 'last_month') {
    const start = now.getTime() - 30 * 86400000 - yearShift * 365 * 86400000;
    const end   = now.getTime() - yearShift * 365 * 86400000;
    return [start, end];
  }
  if (period === 'last3' || period === 'last6' || period === 'last12') {
    const monthsBack = period === 'last3' ? 2 : period === 'last6' ? 5 : 11;
    const start = new Date(yr, now.getMonth() - monthsBack, 1).getTime();
    let until;
    if (yearShift === 0) until = now.getTime();
    else until = new Date(yr, now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
    return [start, until];
  }
  return null;
}

function filterByWindow(snapshots, win) {
  if (!win) return [];
  const [from, to] = win;
  return snapshots.filter(s => {
    const ts = s.date ? parseInvoiceDate(s.date).getTime() : s.ts;
    return Number.isFinite(ts) && ts >= from && ts <= to;
  });
}

export function referenceMonths(currency, period) {
  const byYear = state.yoyData[currency];
  if (!byYear || period === 'last_month') return [];
  const win = periodWindow(period, 0);
  const covered = new Set();
  for (const s of state.history) {
    if (!s.date || (s.currency || 'EUR') !== currency) continue;
    const d = parseInvoiceDate(s.date);
    if (!Number.isNaN(d.getTime())) covered.add(`${d.getFullYear()}-${d.getMonth()}`);
  }
  const out = [];
  for (const [yStr, arr] of Object.entries(byYear)) {
    if (!Array.isArray(arr) || arr.length !== 12) continue;
    const y = Number(yStr);
    arr.forEach((v, m) => {
      const value = Number(v) || 0;
      if (value <= 0 || covered.has(`${y}-${m}`)) return;
      if (win) {
        const start = new Date(y, m, 1).getTime();
        if (start < win[0] || start > win[1]) return;
      }
      out.push({ y, m, value });
    });
  }
  return out;
}

export function computeYoYBaseline(currency, prevWindow, prevYear) {
  if (!prevWindow) return null;
  const [from, to] = prevWindow;

  const histInCur = state.history.filter(s => (s.currency || 'EUR') === currency);
  const histInWin = filterByWindow(histInCur, prevWindow);
  const baseKPI = computeKPIs(histInWin);

  const covered = new Set();
  for (const s of histInWin) {
    if (!s.date) continue;
    const d = parseInvoiceDate(s.date);
    if (Number.isNaN(d.getTime())) continue;
    covered.add(`${d.getFullYear()}-${d.getMonth()}`);
  }

  let backfillGross = 0;
  if (state.yoyData[currency]) {
    const fromD = parseInvoiceDate(from);
    const toD = parseInvoiceDate(to);
    const cursor = new Date(fromD.getFullYear(), fromD.getMonth(), 1);
    while (cursor.getTime() <= toD.getTime()) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const key = `${y}-${m}`;
      if (!covered.has(key)) {
        const monthArr = state.yoyData[currency][y];
        if (Array.isArray(monthArr) && monthArr.length === 12) {
          backfillGross += Number(monthArr[m]) || 0;
        }
      }
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  const total = round2(baseKPI.total + backfillGross);
  const net   = round2(baseKPI.net + backfillGross);
  const tax   = baseKPI.tax;
  const count = baseKPI.count;
  const avg   = count > 0 ? round2(total / count) : 0;

  if (total === 0 && net === 0 && tax === 0 && count === 0) return null;
  return { total, net, tax, count, avg };
}

export function yoyDelta(currentValue, prevValue) {
  if (prevValue === null || prevValue === undefined) {
    return { glyph: '\u2013', pct: '', cls: 'none' };
  }
  if (prevValue === 0) {
    if (currentValue > 0) return { glyph: '\u25b2', pct: '\u2014', cls: 'up' };
    return { glyph: '\u2013', pct: '', cls: 'flat' };
  }
  const diff = currentValue - prevValue;
  const pct = Math.round((diff / prevValue) * 100);
  if (pct === 0) return { glyph: '\u2013', pct: '0%', cls: 'flat' };
  if (pct > 0)  return { glyph: '\u25b2', pct: `+${pct}%`, cls: 'up' };
  return { glyph: '\u25bc', pct: `${pct}%`, cls: 'down' };
}

export function topBuyers(snapshots, n = 3) {
  const map = new Map();
  for (const s of snapshots) {
    const name = s.buyerName || '—';
    const cur = map.get(name) || { name, total: 0, count: 0 };
    cur.total += Number(s.total) || 0;
    cur.count += 1;
    map.set(name, cur);
  }
  return Array.from(map.values())
    .map(b => ({ ...b, total: round2(b.total) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, n);
}

export function monthlyTotals(snapshots, period = null, refs = []) {
  const buckets = new Map();
  const now = new Date();
  let firstY, firstM;
  if (period === 'last_year') {
    firstY = now.getFullYear() - 1;
    firstM = 0;
  } else if (period === 'ytd') {
    firstY = now.getFullYear();
    firstM = 0;
  } else {
    const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    firstY = start.getFullYear();
    firstM = start.getMonth();
  }
  for (let i = 0; i < 12; i++) {
    const d = new Date(firstY, firstM + i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    buckets.set(ym, {
      ym,
      label: d.toLocaleDateString(CURRENT_LANG, { month: 'short' }),
      total: 0,
    });
  }
  for (const s of snapshots) {
    if (!s.date) continue;
    const d = parseInvoiceDate(s.date);
    if (Number.isNaN(d.getTime())) continue;
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(ym);
    if (bucket) bucket.total += Number(s.total) || 0;
  }
  for (const r of refs) {
    const bucket = buckets.get(`${r.y}-${String(r.m + 1).padStart(2, '0')}`);
    if (bucket) bucket.total += r.value;
  }
  return Array.from(buckets.values()).map(b => ({ ...b, total: round2(b.total) }));
}

export function monthYoYValue(currency, ym) {
  const [yStr, mStr] = ym.split('-');
  const prevY = Number(yStr) - 1;
  const monthIdx = Number(mStr) - 1;
  let total = 0;
  let hasData = false;

  for (const s of state.history) {
    if (!s.date) continue;
    if ((s.currency || 'EUR') !== currency) continue;
    const d = parseInvoiceDate(s.date);
    if (Number.isNaN(d.getTime())) continue;
    if (d.getFullYear() === prevY && d.getMonth() === monthIdx) {
      total += Number(s.total) || 0;
      hasData = true;
    }
  }

  if (!hasData && state.yoyData[currency]) {
    const arr = state.yoyData[currency][prevY];
    if (Array.isArray(arr) && arr.length === 12) {
      const v = Number(arr[monthIdx]) || 0;
      if (v > 0) {
        total = v;
        hasData = true;
      }
    }
  }

  return hasData ? round2(total) : null;
}

export function computeQuarterlyBreakdown(snapshots, year) {
  const empty = () => ({
    S:  { net: 0, tax: 0 },
    AE: { net: 0 },
    Z:  { net: 0 },
    E:  { net: 0 },
    O:  { net: 0 },
  });
  const quarters = [empty(), empty(), empty(), empty()];
  const yearTotals = empty();

  for (const s of snapshots) {
    if (!s.date) continue;
    const d = parseInvoiceDate(s.date);
    if (Number.isNaN(d.getTime())) continue;
    if (d.getFullYear() !== year) continue;
    const q = Math.floor(d.getMonth() / 3);
    const mode = (s.form && s.form.taxmode) || 'S';

    const { net, tax } = snapshotNetTax(s);

    const target = quarters[q][mode] || quarters[q].O;
    target.net += net;
    if (mode === 'S') target.tax += tax;

    const yt = yearTotals[mode] || yearTotals.O;
    yt.net += net;
    if (mode === 'S') yt.tax += tax;
  }

  const round = (obj) => {
    for (const k of Object.keys(obj)) {
      obj[k].net = round2(obj[k].net);
      if (obj[k].tax !== undefined) obj[k].tax = round2(obj[k].tax);
    }
  };
  for (const qb of quarters) round(qb);
  round(yearTotals);

  return {
    quarters: quarters.map((qb, i) => ({ q: i + 1, ...qb })),
    yearTotals,
  };
}

export function availableYearsInHistory() {
  const set = new Set();
  for (const s of state.history) {
    if (!s.date) continue;
    const d = parseInvoiceDate(s.date);
    if (!Number.isNaN(d.getTime())) set.add(d.getFullYear());
  }
  if (set.size === 0) set.add(new Date().getFullYear());
  return Array.from(set).sort((a, b) => b - a);
}
