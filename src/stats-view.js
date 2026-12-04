import { downloadBlob } from './desktop.js';
import { $, currencySymbol, esc, moneyHtml, parseInvoiceDate, todayLocalISO } from './helpers.js';
import { applyTranslations, formatUIDate, t } from './i18n.js';
import { closeModal, openModal } from './modals.js';
import { state } from './state.js';
import { availableYearsInHistory, computeKPIs, computeQuarterlyBreakdown, computeYoYBaseline, filterByPeriod, groupByCurrency, monthlyTotals, monthYoYValue, periodWindow, referenceMonths, snapshotNetTax, topBuyers, yoyDelta } from './stats.js';
import { toast } from './toast.js';
import { fmt, round2 } from './utils.js';
import { openYoYBackfillModal, updateYoYToggleButton } from './yoy.js';

function renderMonthlyChartSVG(months, currency) {
  const W = 560, H = 140, P_TOP = 16, P_BOT = 28, P_LEFT = 8, P_RIGHT = 8;
  const yoyOn = state.yoyEnabled;

  const prevByIdx = months.map(m => yoyOn ? monthYoYValue(currency, m.ym) : null);

  const allValues = months.map(m => m.total).concat(prevByIdx.filter(v => v !== null));
  const max = Math.max(1, ...allValues);

  const innerW = W - P_LEFT - P_RIGHT;
  const innerH = H - P_TOP - P_BOT;
  const slot = innerW / months.length;
  const barW = yoyOn ? Math.max(2, slot * 0.225) : Math.max(3, slot * 0.45);
  const sym = currencySymbol(currency);
  const currentYm = todayLocalISO().slice(0, 7);

  const bars = months.map((m, i) => {
    const h = (m.total / max) * innerH;
    const xCur = yoyOn
      ? P_LEFT + i * slot + (slot / 2 - barW - 1)
      : P_LEFT + i * slot + (slot - barW) / 2;
    const yCur = P_TOP + (innerH - h);

    let prevBarSVG = '';
    let tip = `${m.label}: ${fmt(m.total)} ${sym}`;
    if (yoyOn) {
      const prev = prevByIdx[i];
      if (prev !== null) {
        const delta = yoyDelta(m.total, prev);
        const arrowText = delta.pct ? `${delta.glyph} ${delta.pct}` : delta.glyph;
        const prevYear = Number(m.ym.split('-')[0]) - 1;
        tip += `\u2002\u00b7\u2002vs. ${prevYear}: ${fmt(prev)} ${sym} ${arrowText}`;
        const STROKE = 1;
        const hPrev = (prev / max) * innerH;
        if (hPrev > 0) {
          const hPath = Math.max(0, hPrev - STROKE);
          const xPath = P_LEFT + i * slot + (slot / 2 + 1) + STROKE / 2;
          const yPath = P_TOP + (innerH - hPrev) + STROKE / 2;
          const wPath = Math.max(0, barW - STROKE);
          prevBarSVG = `<rect x="${xPath.toFixed(1)}" y="${yPath.toFixed(1)}" width="${wPath.toFixed(1)}" height="${hPath.toFixed(1)}" class="stats-bar-prev" stroke-width="${STROKE}"></rect>`;
        }
      }
    }
    const hitX = P_LEFT + i * slot;
    const labelX = P_LEFT + i * slot + slot / 2;
    const current = m.ym === currentYm ? ' is-current' : '';
    return `<g>` +
      `<rect class="stats-bar${current}" x="${xCur.toFixed(1)}" y="${yCur.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}"></rect>` +
      prevBarSVG +
      `<text class="${current.trim()}" x="${labelX.toFixed(1)}" y="${(H - 8).toFixed(1)}" text-anchor="middle" font-size="8">${esc(m.label)}</text>` +
      `<rect class="stats-bar-hit" x="${hitX.toFixed(1)}" y="${P_TOP}" width="${slot.toFixed(1)}" height="${innerH}" fill="transparent" data-tip="${esc(tip)}"></rect>` +
      `</g>`;
  }).join('');
  return `<div class="stats-chart-wrap-inner">` +
    `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="stats-chart" role="img">${bars}</svg>` +
    `<div class="stats-chart-tooltip" hidden></div>` +
    `</div>`;
}

function attachChartTooltips() {
  const body = $('statsBody');
  if (!body || body.dataset.tooltipsBound === '1') return;
  body.dataset.tooltipsBound = '1';
  body.addEventListener('mousemove', (e) => {
    const hit = e.target.closest('.stats-bar-hit');
    if (!hit) return;
    const wrap = hit.closest('.stats-chart-wrap-inner');
    const tip = wrap && wrap.querySelector('.stats-chart-tooltip');
    if (!tip) return;
    tip.textContent = hit.getAttribute('data-tip') || '';
    tip.hidden = false;
    const wrapRect = wrap.getBoundingClientRect();
    const x = e.clientX - wrapRect.left;
    const y = e.clientY - wrapRect.top;
    tip.style.left = `${Math.max(4, Math.min(wrapRect.width - tip.offsetWidth - 4, x - tip.offsetWidth / 2))}px`;
    tip.style.top  = `${Math.max(4, y - tip.offsetHeight - 8)}px`;
  });
  body.addEventListener('mouseleave', () => {
    for (const tip of body.querySelectorAll('.stats-chart-tooltip')) tip.hidden = true;
  }, true);
}

let statsView = 'overview';
let statsYear = new Date().getFullYear();
export let statsBuyerDrillDown = null;

function renderStatisticsOverview() {
  const period = $('statsPeriod').value;
  const filtered = filterByPeriod(state.history, period);
  const body = $('statsBody');
  if (!body) return;

  if (state.history.length === 0 && Object.keys(state.yoyData).length === 0) {
    body.innerHTML = `
      <div class="stats-empty-cta-wrap">
        <h3>${esc(t('stats_empty_title'))}</h3>
        <p>${esc(t('stats_empty'))}</p>
        <button type="button" class="btn-accent-soft" id="statsEmptyCta">${esc(t('stats_empty_cta'))}</button>
      </div>`;
    return;
  }

  const groups = groupByCurrency(filtered);
  for (const cur of Object.keys(state.yoyData)) {
    if (!groups.has(cur) && referenceMonths(cur, period).length > 0) groups.set(cur, []);
  }
  if (groups.size === 0) {
    body.innerHTML = `<div class="stats-empty">${esc(t('stats_empty_period'))}</div>`;
    return;
  }

  const ordered = Array.from(groups.entries())
    .map(([cur, list]) => {
      const refs = referenceMonths(cur, period);
      const refTotal = round2(refs.reduce((sum, r) => sum + r.value, 0));
      const kpi = computeKPIs(list);
      kpi.total = round2(kpi.total + refTotal);
      kpi.net = round2(kpi.net + refTotal);
      return { cur, list, refs, refTotal, kpi };
    })
    .sort((a, b) => b.kpi.total - a.kpi.total);

  const prevWindow = state.yoyEnabled ? periodWindow(period, 1) : null;
  const yoyByCurrency = {};
  if (prevWindow) {
    for (const { cur } of ordered) {
      yoyByCurrency[cur] = computeYoYBaseline(cur, prevWindow, new Date().getFullYear() - 1);
    }
  }

  const kpiCard = (labelKey, value, sym, prev) => {
    let arrowHTML = '';
    if (state.yoyEnabled && prev !== undefined && value !== null) {
      const d = yoyDelta(value, prev);
      arrowHTML = `<span class="yoy-arrow yoy-${d.cls}">${esc(d.glyph)}${d.pct ? ` <span class="yoy-pct">${esc(d.pct)}</span>` : ''}</span>`;
    }
    const shown = value === null ? '—' : moneyHtml(`${fmt(value)} ${sym}`);
    return `<div class="stats-kpi"><div class="stats-kpi-label">${esc(t(labelKey))}</div><div class="stats-kpi-value">${shown}${arrowHTML}</div></div>`;
  };

  const blocks = ordered.map(({ cur, list, refs, refTotal, kpi }) => {
    const sym = currencySymbol(cur);
    const tops = topBuyers(list, 3);
    const months = monthlyTotals(list, period, refs);
    const prev = yoyByCurrency[cur];
    const chartHeading = period === 'last_year'
      ? String(new Date().getFullYear() - 1)
      : period === 'ytd'
      ? String(new Date().getFullYear())
      : t('stats_last_12_months');

    const topsHTML = tops.length === 0 ? '' : `
      <div class="stats-tops">
        <div class="stats-subhead">${esc(t('stats_top_buyers'))}</div>
        <ol>
          ${tops.map(b => {
            const pct = kpi.total > 0 ? Math.round((b.total / kpi.total) * 100) : 0;
            return `<li><button class="stats-buyer-btn" type="button" data-buyer="${esc(b.name)}"><span class="stats-buyer-name">${esc(b.name)}</span><span class="stats-buyer-meta">${moneyHtml(`${fmt(b.total)} ${sym}`)} · ${pct}%</span></button></li>`;
          }).join('')}
        </ol>
      </div>`;

    const kpisHTML = `
      <div class="stats-kpis">
        ${kpiCard('stats_kpi_total', kpi.total, sym, prev ? prev.total : undefined)}
        ${kpiCard('stats_kpi_net',   kpi.net,   sym, prev ? prev.net   : undefined)}
        ${kpiCard('stats_kpi_tax',   kpi.tax,   sym, prev ? prev.tax   : undefined)}
        ${kpiCard('stats_kpi_avg',   kpi.count > 0 ? kpi.avg : null, sym, prev ? prev.avg : undefined)}
      </div>`;

    const refNote = refTotal > 0
      ? ` · ${esc(t('stats_incl_references')).replace('{amount}', () => moneyHtml(`${fmt(refTotal)} ${sym}`))}`
      : '';

    return `
      <div class="stats-block">
        <div class="stats-block-head">${esc(cur)} <span class="stats-block-count">· ${kpi.count} ${esc(t(kpi.count === 1 ? 'stats_invoice' : 'stats_invoices'))}${refNote}</span></div>
        ${kpisHTML}
        <div class="stats-chart-wrap">
          <div class="stats-subhead">${esc(chartHeading)}</div>
          ${renderMonthlyChartSVG(months, cur)}
        </div>
        ${topsHTML}
      </div>`;
  }).join('');

  let yoyBanner = '';
  if (state.yoyEnabled && prevWindow) {
    const anyData = ordered.some(({ cur }) => yoyByCurrency[cur] !== null);
    if (!anyData) {
      yoyBanner = `
        <div class="yoy-banner">
          <span>${esc(t('yoy_hint_no_data'))}</span>
          <button class="tiny-btn" id="yoyOpenBackfill" type="button" data-i18n="yoy_set_reference"></button>
        </div>`;
    }
  } else if (state.yoyEnabled && !prevWindow) {
    yoyBanner = `<div class="yoy-banner yoy-banner-info">${esc(t('yoy_hint_no_period'))}</div>`;
  }

  body.innerHTML = yoyBanner + blocks;
  attachChartTooltips();
  applyTranslations(body);
}

function renderStatisticsQuarters() {
  const body = $('statsBody');
  if (!body) return;

  if (state.history.length === 0) {
    body.innerHTML = `<div class="stats-empty">${esc(t('stats_empty'))}</div>`;
    return;
  }

  const inYear = state.history.filter(s => {
    if (!s.date) return false;
    const d = parseInvoiceDate(s.date);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === statsYear;
  });

  if (inYear.length === 0) {
    body.innerHTML = `<div class="stats-empty">${esc(t('stats_empty_year'))}</div>`;
    return;
  }

  const groups = groupByCurrency(inYear);
  const ordered = Array.from(groups.entries())
    .map(([cur, list]) => ({ cur, list, breakdown: computeQuarterlyBreakdown(list, statsYear) }))
    .sort((a, b) => b.list.length - a.list.length);

  const cell = (val, sym) => val > 0
    ? moneyHtml(`${fmt(val)} ${sym}`)
    : `<span class="qb-zero">—</span>`;

  const blocks = ordered.map(({ cur, list, breakdown }) => {
    const sym = currencySymbol(cur);
    const modesWithData = new Set(['S']);
    for (const qb of breakdown.quarters) {
      if (qb.AE.net > 0) modesWithData.add('AE');
      if (qb.Z.net > 0)  modesWithData.add('Z');
      if (qb.E.net > 0)  modesWithData.add('E');
      if (qb.O.net > 0)  modesWithData.add('O');
    }
    const showAE = modesWithData.has('AE');
    const showZ  = modesWithData.has('Z');
    const showE  = modesWithData.has('E');
    const showO  = modesWithData.has('O');

    const headers = [
      `<th>${esc(t('qb_quarter'))}</th>`,
      `<th class="num">${esc(t('qb_standard_net'))}</th>`,
      `<th class="num">${esc(t('qb_standard_vat'))}</th>`,
    ];
    if (showAE) headers.push(`<th class="num">${esc(t('qb_reverse_charge'))}</th>`);
    if (showZ)  headers.push(`<th class="num">${esc(t('qb_zero_rate'))}</th>`);
    if (showE)  headers.push(`<th class="num">${esc(t('qb_exempt'))}</th>`);
    if (showO)  headers.push(`<th class="num">${esc(t('qb_out_of_scope'))}</th>`);

    const bodyRows = breakdown.quarters.map(qb => {
      const cells = [
        `<td>${esc(t('qb_q' + qb.q))}</td>`,
        `<td class="num">${cell(qb.S.net, sym)}</td>`,
        `<td class="num">${cell(qb.S.tax, sym)}</td>`,
      ];
      if (showAE) cells.push(`<td class="num">${cell(qb.AE.net, sym)}</td>`);
      if (showZ)  cells.push(`<td class="num">${cell(qb.Z.net,  sym)}</td>`);
      if (showE)  cells.push(`<td class="num">${cell(qb.E.net,  sym)}</td>`);
      if (showO)  cells.push(`<td class="num">${cell(qb.O.net,  sym)}</td>`);
      return `<tr>${cells.join('')}</tr>`;
    }).join('');

    const yt = breakdown.yearTotals;
    const totalCells = [
      `<td><strong>${esc(t('qb_year_total'))}</strong></td>`,
      `<td class="num"><strong>${cell(yt.S.net, sym)}</strong></td>`,
      `<td class="num"><strong>${cell(yt.S.tax, sym)}</strong></td>`,
    ];
    if (showAE) totalCells.push(`<td class="num"><strong>${cell(yt.AE.net, sym)}</strong></td>`);
    if (showZ)  totalCells.push(`<td class="num"><strong>${cell(yt.Z.net,  sym)}</strong></td>`);
    if (showE)  totalCells.push(`<td class="num"><strong>${cell(yt.E.net,  sym)}</strong></td>`);
    if (showO)  totalCells.push(`<td class="num"><strong>${cell(yt.O.net,  sym)}</strong></td>`);

    return `
      <div class="stats-block">
        <div class="stats-block-head">${esc(cur)} <span class="stats-block-count">· ${list.length} ${esc(t(list.length === 1 ? 'stats_invoice' : 'stats_invoices'))}</span></div>
        <div class="qb-table-wrap">
          <table class="qb-table">
            <thead><tr>${headers.join('')}</tr></thead>
            <tbody>${bodyRows}</tbody>
            <tfoot><tr class="qb-total">${totalCells.join('')}</tr></tfoot>
          </table>
        </div>
      </div>`;
  }).join('');

  body.innerHTML = blocks;
}

function buyerSnapshotsInPeriod(buyerName) {
  const target = (buyerName || '').toLowerCase().trim();
  return filterByPeriod(state.history, $('statsPeriod').value).filter(s =>
    (s.buyerName || '').toLowerCase().trim() === target);
}

function renderStatisticsBuyer(buyerName) {
  const body = $('statsBody');
  if (!body) return;

  const matched = buyerSnapshotsInPeriod(buyerName);

  if (matched.length === 0) {
    body.innerHTML = `
      <div class="stats-buyer-detail">
        <div class="stats-buyer-head">
          <button class="tiny-btn stats-back-btn" id="statsBackBtn" type="button" data-i18n="stats_back"></button>
          <h3 class="stats-buyer-title">${esc(buyerName)}</h3>
        </div>
        <div class="stats-empty">${esc(t('stats_empty_period'))}</div>
      </div>`;
    applyTranslations(body);
    return;
  }

  const groups = groupByCurrency(matched);
  const ordered = Array.from(groups.entries())
    .map(([cur, list]) => ({ cur, list, kpi: computeKPIs(list) }))
    .sort((a, b) => b.kpi.total - a.kpi.total);

  const datedSorted = matched
    .filter(s => s.date)
    .sort((a, b) => parseInvoiceDate(a.date).getTime() - parseInvoiceDate(b.date).getTime());
  const firstInv = datedSorted[0];
  const lastInv  = datedSorted[datedSorted.length - 1];

  const formatDate = (iso) => {
    if (!iso) return '';
    return formatUIDate(iso);
  };

  const blocks = ordered.map(({ cur, list, kpi }) => {
    const sym = currencySymbol(cur);
    const sortedList = list.slice().sort((a, b) => {
      const ta = a.date ? parseInvoiceDate(a.date).getTime() : a.ts;
      const tb = b.date ? parseInvoiceDate(b.date).getTime() : b.ts;
      return tb - ta;
    });
    const rows = sortedList.map(s => `
      <tr>
        <td>${esc(formatDate(s.date))}</td>
        <td>${esc(s.number || '—')}${s.imported ? ` <span class="qb-zero">(${esc(t('history_imported_marker'))})</span>` : ''}</td>
        <td class="num">${moneyHtml(`${fmt(Number(s.total) || 0)} ${sym}`)}</td>
      </tr>`).join('');

    return `
      <div class="stats-block">
        <div class="stats-block-head">${esc(cur)} <span class="stats-block-count">· ${kpi.count} ${esc(t(kpi.count === 1 ? 'stats_invoice' : 'stats_invoices'))}</span></div>
        <div class="stats-kpis">
          <div class="stats-kpi"><div class="stats-kpi-label">${esc(t('stats_kpi_total'))}</div><div class="stats-kpi-value">${moneyHtml(`${fmt(kpi.total)} ${sym}`)}</div></div>
          <div class="stats-kpi"><div class="stats-kpi-label">${esc(t('stats_kpi_avg'))}</div><div class="stats-kpi-value">${moneyHtml(`${fmt(kpi.avg)} ${sym}`)}</div></div>
          <div class="stats-kpi"><div class="stats-kpi-label">${esc(t('stats_buyer_first'))}</div><div class="stats-kpi-value">${esc(formatDate(firstInv && firstInv.date))}</div></div>
          <div class="stats-kpi"><div class="stats-kpi-label">${esc(t('stats_buyer_last'))}</div><div class="stats-kpi-value">${esc(formatDate(lastInv && lastInv.date))}</div></div>
        </div>
        <div class="qb-table-wrap">
          <table class="qb-table stats-buyer-invoices">
            <thead>
              <tr>
                <th>${esc(t('stats_buyer_col_date'))}</th>
                <th>${esc(t('stats_buyer_col_number'))}</th>
                <th class="num">${esc(t('stats_buyer_col_total'))}</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }).join('');

  body.innerHTML = `
    <div class="stats-buyer-detail">
      <div class="stats-buyer-head">
        <button class="tiny-btn stats-back-btn" id="statsBackBtn" type="button" data-i18n="stats_back"></button>
        <h3 class="stats-buyer-title">${esc(buyerName)}</h3>
      </div>
      ${blocks}
    </div>`;
  applyTranslations(body);
}

function updateStatsViewControls() {
  const periodWrap = $('statsPeriodWrap');
  const yearWrap   = $('statsYearWrap');
  const overviewBtn = $('statsTabOverview');
  const quartersBtn = $('statsTabQuarters');
  if (periodWrap) periodWrap.style.display = statsView === 'overview' ? '' : 'none';
  if (yearWrap)   yearWrap.style.display   = statsView === 'quarters' ? '' : 'none';
  if (overviewBtn) overviewBtn.classList.toggle('active', statsView === 'overview');
  if (quartersBtn) quartersBtn.classList.toggle('active', statsView === 'quarters');
}

function refreshStatsYearSelector() {
  const sel = $('statsYear');
  if (!sel) return;
  const years = availableYearsInHistory();
  if (!years.includes(statsYear)) statsYear = years[0];
  sel.innerHTML = years.map(y => `<option value="${y}"${y === statsYear ? ' selected' : ''}>${y}</option>`).join('');
}

export function renderStatistics() {
  updateStatsViewControls();
  if (statsView === 'overview' && statsBuyerDrillDown) {
    renderStatisticsBuyer(statsBuyerDrillDown);
  } else if (statsView === 'overview') {
    renderStatisticsOverview();
  } else {
    renderStatisticsQuarters();
  }
}

function setStatsView(v) {
  if (v !== 'overview' && v !== 'quarters') return;
  statsView = v;
  statsBuyerDrillDown = null;
  if (v === 'quarters') refreshStatsYearSelector();
  renderStatistics();
}

export function setStatsBuyerDrillDown(name) {
  statsBuyerDrillDown = name || null;
  renderStatistics();
}

function csvField(v) {
  if (v === null || v === undefined) return '""';
  let text = String(v);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(,\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function buildCSV(headers, rows) {
  const sep = ';';
  const lines = [headers.map(csvField).join(sep)];
  for (const row of rows) lines.push(row.map(csvField).join(sep));
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function csvNum(n) {
  return round2(Number(n) || 0).toFixed(2).replace('.', ',');
}

async function exportOverviewCSV() {
  const period = $('statsPeriod').value;
  const filtered = filterByPeriod(state.history, period);
  if (filtered.length === 0) { toast(t('msg_csv_no_data'), 'err'); return; }
  const sorted = filtered.slice().sort((a, b) => {
    const ta = a.date ? parseInvoiceDate(a.date).getTime() : a.ts;
    const tb = b.date ? parseInvoiceDate(b.date).getTime() : b.ts;
    return tb - ta;
  });
  const headers = ['date', 'number', 'buyer', 'currency', 'net', 'vat', 'gross', 'mode', 'category', 'project', 'source'].map(k => t('csv_' + k));
  const rows = sorted.map(s => {
    const { net, tax } = snapshotNetTax(s);
    return [
      s.date || '',
      s.number || '',
      s.buyerName || '',
      s.currency || 'EUR',
      csvNum(net),
      csvNum(tax),
      csvNum(s.total),
      (s.form && s.form.taxmode) || '',
      (s.form && s.form.category) || '',
      (s.form && s.form.project) || '',
      t(s.imported ? 'csv_source_manual' : 'csv_source_generated'),
    ];
  });
  const csv = buildCSV(headers, rows);
  const ts = todayLocalISO();
  const periodLabel = period.replace(/[^a-z0-9]/gi, '_');
  if (!(await downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    `erechnung-stats-${periodLabel}-${ts}.csv`))) return;
  toast(t('msg_csv_exported'), 'ok');
}

async function exportQuartersCSV() {
  const inYear = state.history.filter(s => {
    if (!s.date) return false;
    const d = parseInvoiceDate(s.date);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === statsYear;
  });
  if (inYear.length === 0) { toast(t('msg_csv_no_data'), 'err'); return; }
  const groups = groupByCurrency(inYear);
  const headers = ['currency', 'quarter', 'standard_net', 'standard_vat', 'rc_net', 'zero_net', 'exempt_net', 'oos_net']
    .map(k => t('csv_' + k));
  const rows = [];
  for (const [cur, list] of groups.entries()) {
    const breakdown = computeQuarterlyBreakdown(list, statsYear);
    for (const qb of breakdown.quarters) {
      rows.push([
        cur, `Q${qb.q}`,
        csvNum(qb.S.net), csvNum(qb.S.tax),
        csvNum(qb.AE.net), csvNum(qb.Z.net), csvNum(qb.E.net), csvNum(qb.O.net),
      ]);
    }
    const yt = breakdown.yearTotals;
    rows.push([
      cur, t('csv_year_total', { year: statsYear }),
      csvNum(yt.S.net), csvNum(yt.S.tax),
      csvNum(yt.AE.net), csvNum(yt.Z.net), csvNum(yt.E.net), csvNum(yt.O.net),
    ]);
  }
  const csv = buildCSV(headers, rows);
  if (!(await downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    `erechnung-quarters-${statsYear}.csv`))) return;
  toast(t('msg_csv_exported'), 'ok');
}

async function exportBuyerCSV() {
  if (!statsBuyerDrillDown) { toast(t('msg_csv_no_data'), 'err'); return; }
  const matched = buyerSnapshotsInPeriod(statsBuyerDrillDown);
  if (matched.length === 0) { toast(t('msg_csv_no_data'), 'err'); return; }
  const sorted = matched.slice().sort((a, b) => {
    const ta = a.date ? parseInvoiceDate(a.date).getTime() : a.ts;
    const tb = b.date ? parseInvoiceDate(b.date).getTime() : b.ts;
    return tb - ta;
  });
  const headers = ['date', 'number', 'currency', 'net', 'vat', 'gross', 'mode', 'category', 'project', 'source'].map(k => t('csv_' + k));
  const rows = sorted.map(s => {
    const { net, tax } = snapshotNetTax(s);
    return [
      s.date || '',
      s.number || '',
      s.currency || 'EUR',
      csvNum(net),
      csvNum(tax),
      csvNum(s.total),
      (s.form && s.form.taxmode) || '',
      (s.form && s.form.category) || '',
      (s.form && s.form.project) || '',
      t(s.imported ? 'csv_source_manual' : 'csv_source_generated'),
    ];
  });
  const csv = buildCSV(headers, rows);
  const slug = statsBuyerDrillDown.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (!(await downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    `erechnung-buyer-${slug || 'export'}.csv`))) return;
  toast(t('msg_csv_exported'), 'ok');
}

function exportStatsCSV() {
  if (state.history.length === 0) { toast(t('msg_csv_no_data'), 'err'); return; }
  if (statsView === 'quarters') {
    exportQuartersCSV();
  } else if (statsBuyerDrillDown) {
    exportBuyerCSV();
  } else {
    exportOverviewCSV();
  }
}

export function openStatsModal() {
  const modal = $('statsModal');
  if (!modal) return;
  statsBuyerDrillDown = null;
  statsView = 'overview';
  openModal(modal);
  updateYoYToggleButton();
  renderStatistics();
}
export function closeStatsModal() {
  const modal = $('statsModal');
  if (!modal) return;
  closeModal(modal);
}

export function setupStatsView() {
  $('statsClose').addEventListener('click', closeStatsModal);
  $('statsPeriod').addEventListener('change', renderStatistics);
  $('statsTabOverview').addEventListener('click', () => setStatsView('overview'));
  $('statsTabQuarters').addEventListener('click', () => setStatsView('quarters'));
  $('statsYear').addEventListener('change', (e) => {
    statsYear = Number(e.target.value);
    renderStatistics();
  });
  $('statsExportCsv').addEventListener('click', exportStatsCSV);
  $('statsBody').addEventListener('click', (e) => {
    const buyerBtn = e.target.closest('.stats-buyer-btn');
    if (buyerBtn) {
      setStatsBuyerDrillDown(buyerBtn.getAttribute('data-buyer'));
      return;
    }
    const back = e.target.closest('#statsBackBtn');
    if (back) {
      setStatsBuyerDrillDown(null);
      return;
    }
    const yoyOpen = e.target.closest('#yoyOpenBackfill');
    if (yoyOpen) {
      openYoYBackfillModal();
      return;
    }
    if (e.target.closest('#statsEmptyCta')) closeStatsModal();
  });
  $('statsModal').addEventListener('click', (e) => {
    if (e.target === $('statsModal')) closeStatsModal();
  });
}
