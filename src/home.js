import { onDayChange } from './day.js';
import { storedDueDays } from './details.js';
import { newEstimate, openEstimate, openEstimateId, startInvoiceFromEstimate } from './estimate-editor.js';
import {
  deleteEstimate, duplicateEstimate, effectiveStatus, estimateTotals, filterEstimates, getEstimate,
  isExpiringSoon, listEstimates, onEstimatesChange, restoreEstimate, setEstimateStatus,
} from './estimates.js';
import { exportEstimatePDF } from './export.js';
import { $, currencySymbol, esc, icon, parseInvoiceDate, todayLocalISO } from './helpers.js';
import {
  applyHistorySnapshot, getSnapshotStatus, latestExportedSnapshot, onHistoryChange, openHistoryModal, presetHistoryFilter,
  snapshotSearchHaystack,
} from './history.js';
import { computeHomeStats } from './home-stats.js';
import { CURRENT_LANG, formatUIDate, t } from './i18n.js';
import {
  hasUnexportedInvoiceWork, invoiceDraftSummary, openInvoiceEditor, requestDuplicateLast, requestNewInvoice,
  requestReplaceInvoice,
} from './invoice.js';
import { layer } from './layers.js';
import { computeReceivables } from './receivables.js';
import { closeReceivablesLayers, renderReceivables } from './receivables-view.js';
import { HISTORY_KEY, state } from './state.js';
import { openStatsModal } from './stats-view.js';
import { toast } from './toast.js';
import { fmt } from './utils.js';
import { currentView, onViewChange } from './views.js';

const HOME_HISTORY_LIMIT = 8;
const MENU_GAP = 6;
const MENU_MARGIN = 8;
const DAY_MS = 86400000;

let _estimateFilter = 'open';
let _renderedSnaps = [];
let _menuId = null;
let _menuTrigger = null;

const money = (n, currency) => `${fmt(n)} ${currencySymbol(currency || 'EUR')}`.trim();

function formatDate(iso) {
  return formatUIDate(iso);
}

function daysUntil(iso, today) {
  return Math.round((parseInvoiceDate(iso) - parseInvoiceDate(today)) / DAY_MS);
}

function isShown(el) {
  return !!el && el.isConnected && el.getClientRects().length > 0;
}

function focusFirst(...candidates) {
  const el = candidates.find(isShown);
  el?.focus();
  return el || null;
}

function homeButton(key) {
  return $('homeView')?.querySelector(`[data-return-key="${CSS.escape(key)}"]`) || null;
}

function tileMeta(number, buyer) {
  return [number || t('crumb_untitled'), buyer].filter(Boolean).join(' · ');
}

function heldEstimateDraft() {
  const id = openEstimateId();
  const est = id ? getEstimate(id) : null;
  return est && effectiveStatus(est) === 'draft' ? est : null;
}

function renderQuickActions() {
  const snap = latestExportedSnapshot();
  $('homeDuplicateLast').hidden = !snap;
  if (snap) $('homeDuplicateHint').textContent = tileMeta(snap.number, snap.buyerName);
  const dirty = hasUnexportedInvoiceWork();
  $('homeResumeDraft').hidden = !dirty;
  if (dirty) {
    const { number, buyerName } = invoiceDraftSummary() || {};
    $('homeResumeHint').textContent = tileMeta(number, buyerName);
  }
  const est = heldEstimateDraft();
  $('homeResumeEstimate').hidden = !est;
  if (est) $('homeResumeEstimateHint').textContent = tileMeta(est.number, est.buyer?.name);
}

function validityCell(estimate, status, today) {
  const date = formatDate(estimate.validUntil);
  let hint = '';
  if (status === 'expired') {
    hint = t('est_valid_expired');
  } else if (estimate.validUntil && isExpiringSoon(estimate, today)) {
    const n = daysUntil(estimate.validUntil, today);
    hint = n <= 0 ? t('est_valid_today') : (n === 1 ? t('est_valid_day_left') : t('est_valid_days_left', { n: String(n) }));
  }
  return `<span class="c-date">${esc(date || '—')}</span>`
    + (hint ? `<span class="c-hint c-hint-warn">${esc(hint)}</span>` : '');
}

function estimateRow(estimate, i, today) {
  const status = effectiveStatus(estimate, today);
  const { totals } = estimateTotals(estimate) || {};
  const number = estimate.number || '—';
  const id = esc(estimate.id);
  const project = estimate.project ? `<span class="c-sub">${esc(estimate.project)}</span>` : '';
  return `<li class="home-row est-grid" data-id="${id}">
    <div class="c-id">
      <span class="c-num" id="estRowNum${i}" title="${esc(number)}">${esc(number)}</span>
      <span class="status-pill est-${esc(status)}">${esc(t('est_status_' + status))}</span>
    </div>
    <div class="c-party"><span class="c-buyer">${esc(estimate.buyer?.name || '—')}</span>${project}</div>
    <div class="c-amount num money">${esc(money(totals?.net || 0, estimate.currency))}</div>
    <div class="c-valid">${validityCell(estimate, status, today)}</div>
    <div class="c-actions">
      <button type="button" class="link-plain" data-action="open" data-id="${id}"
              data-return-key="est:${id}:open" aria-describedby="estRowNum${i}">${esc(t('est_action_open'))}</button>
      <button type="button" class="link-muted" data-action="invoice" data-id="${id}"
              data-return-key="est:${id}:invoice" aria-describedby="estRowNum${i}">${esc(t('est_action_invoice'))}</button>
      <button type="button" class="row-more est-menu-btn" data-action="menu" data-id="${id}"
              data-return-key="est:${id}:menu" aria-haspopup="menu" aria-expanded="false" aria-controls="estimateRowMenu"
              aria-label="${esc(t('aria_est_row_menu', { number }))}">${icon('ellipsis')}</button>
    </div>
  </li>`;
}

export function renderEstimateList() {
  const list = $('estimateList');
  if (!list) return;
  const today = todayLocalISO();
  const all = listEstimates() || [];
  const none = all.length === 0;
  $('estimateEmpty').hidden = !none;
  $('estimateTable').hidden = none;
  $('estimateFilter').hidden = none;
  document.querySelectorAll('#estimateFilter button').forEach(btn => {
    const filter = btn.dataset.filter;
    btn.setAttribute('aria-pressed', String(filter === _estimateFilter));
    btn.querySelector('.home-filter-count').textContent = String(filterEstimates(all, filter, today).length);
  });
  if (none) {
    list.innerHTML = '';
    return;
  }
  const shown = filterEstimates(all, _estimateFilter, today);
  list.innerHTML = shown.length
    ? shown.map((e, i) => estimateRow(e, i, today)).join('')
    : `<li class="home-row-empty">${esc(t('est_empty_filter'))}</li>`;
  if (_menuId && isEstimateRowMenuOpen()) {
    const trigger = homeButton(`est:${_menuId}:menu`);
    if (trigger) {
      _menuTrigger = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      positionMenu(trigger, false);
    } else {
      closeEstimateRowMenu();
    }
  }
}

function searchTokens() {
  return ($('homeHistorySearch')?.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
}

function historyRow(snap, i) {
  const status = getSnapshotStatus(snap);
  const ref = snap.estimateRef && snap.estimateRef.number
    ? `<span class="c-sub">${esc(t('home_history_from_estimate', { number: snap.estimateRef.number }))}</span>`
    : '';
  const key = `hist:${snap.ts}:${snap.number || ''}`;
  return `<li class="home-row inv-grid">
    <div class="c-num" id="histRowNum${i}" title="${esc(snap.number || '')}">${esc(snap.number || '—')}</div>
    <div class="c-party">
      <span class="c-buyer-line"><span class="c-buyer">${esc(snap.buyerName || '—')}</span>${status === 'exported' ? '' : `<span class="status-pill ${esc(status)}">${esc(t('history_status_' + status))}</span>`}</span>
      ${ref}
    </div>
    <div class="c-date">${esc(formatDate(snap.date))}</div>
    <div class="c-amount num money">${esc(money(snap.total, snap.currency))}</div>
    <div class="c-actions">
      <button type="button" class="link-plain" data-action="load" data-i="${i}"
              data-return-key="${esc(key)}" aria-describedby="histRowNum${i}">${esc(t('home_history_reload'))}</button>
    </div>
  </li>`;
}

export function renderHomeHistory() {
  const list = $('homeHistoryList');
  if (!list) return;
  const history = state.history || [];
  const none = history.length === 0;
  const tokens = searchTokens();
  const matches = tokens.length
    ? history.filter(s => {
      const hay = snapshotSearchHaystack(s);
      return tokens.every(tok => hay.includes(tok));
    })
    : history;
  _renderedSnaps = matches.slice(0, HOME_HISTORY_LIMIT);
  $('homeHistoryEmpty').hidden = !none;
  $('homeHistoryTable').hidden = none;
  $('homeHistorySearch').hidden = none;
  const all = $('homeHistoryAll');
  all.hidden = none;
  all.textContent = t('home_history_all', { n: String(matches.length) });
  list.innerHTML = _renderedSnaps.length
    ? _renderedSnaps.map(historyRow).join('')
    : `<li class="home-row-empty">${esc(t('empty_filter_title'))}</li>`;
}

function percent(rate) {
  try {
    return new Intl.NumberFormat(CURRENT_LANG, { style: 'percent', maximumFractionDigits: 0 }).format(rate);
  } catch {
    return `${Math.round(rate * 100)} %`;
  }
}

export function renderHomeStats() {
  if (!$('homeStats')) return;
  const s = computeHomeStats(state.history || [], listEstimates() || []);
  $('homeStatYearNet').textContent = money(s.yearNet, s.currency);
  $('homeStatMonthNet').textContent = money(s.monthNet, s.currency);
  $('homeStatCount').textContent = String(s.count);
  $('homeStatOpenEstimates').textContent = money(s.openEstimatesNet, s.currency);
  $('homeStatAcceptRate').textContent = s.acceptRate === null ? '—' : percent(s.acceptRate);
  const recv = computeReceivables(state.history || [], todayLocalISO(), { dueDays: storedDueDays() });
  const overdue = (recv.currencies || []).find(c => c.currency === s.currency);
  $('homeStatOverdue').textContent = money(overdue ? overdue.overdueSum : 0, s.currency);
  $('homeStatAcceptHint').textContent = s.decided
    ? t('home_stat_accept_hint', { accepted: String(s.accepted), decided: String(s.decided) })
    : '';
  const note = $('homeStatsCurrencyNote');
  note.hidden = s.otherCurrencies.length === 0;
  note.textContent = note.hidden ? '' : t('home_stats_other_currencies', { list: s.otherCurrencies.join(', ') });
}

export function renderHome() {
  renderQuickActions();
  renderReceivables();
  renderEstimateList();
  renderHomeHistory();
  renderHomeStats();
}

function menuEl() {
  return $('estimateRowMenu');
}

function menuItems() {
  return [...menuEl().querySelectorAll('.row-menu-item')].filter(b => !b.disabled);
}

export function isEstimateRowMenuOpen() {
  return !!menuEl() && layer('estimateRowMenu').open;
}

function positionMenu(trigger, fresh) {
  const menu = menuEl();
  const r = trigger.getBoundingClientRect();
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  let left = r.right - w;
  left = Math.max(MENU_MARGIN, Math.min(left, window.innerWidth - w - MENU_MARGIN));
  let top = r.bottom + MENU_GAP;
  const flipped = top + h > window.innerHeight - MENU_MARGIN && r.top - h - MENU_GAP >= MENU_MARGIN;
  if (flipped) top = r.top - h - MENU_GAP;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  if (fresh) {
    menu.style.transformOrigin = `${r.left + r.width / 2 - left}px ${flipped ? '100%' : '0'}`;
    layer('estimateRowMenu').motion.set({ y: flipped ? 4 : -4 });
  }
}

function openEstimateRowMenu(trigger, id) {
  const estimate = getEstimate(id);
  if (!estimate) {
    toast(t('msg_estimate_not_found'), 'err');
    return;
  }
  const menu = menuEl();
  const L = layer('estimateRowMenu');
  const wasOpen = L.open;
  if (_menuTrigger && _menuTrigger !== trigger) _menuTrigger.setAttribute('aria-expanded', 'false');
  _menuId = id;
  _menuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  menu.setAttribute('aria-label', t('aria_est_row_menu', { number: estimate.number || '—' }));
  menu.querySelectorAll('[data-status]').forEach(b => {
    b.setAttribute('aria-checked', String(b.dataset.status === estimate.status));
  });
  L.show();
  positionMenu(trigger, !wasOpen);
  if (!wasOpen) L.show();
  const checked = menu.querySelector('[aria-checked="true"]');
  (checked || menuItems()[0])?.focus();
}

export function closeEstimateRowMenu({ restoreFocus = false } = {}) {
  if (!isEstimateRowMenuOpen()) return;
  layer('estimateRowMenu').hide();
  const trigger = _menuTrigger;
  _menuTrigger = null;
  _menuId = null;
  if (trigger) {
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && isShown(trigger)) trigger.focus();
  }
}

function refreshEstimates() {
  renderEstimateList();
  renderHomeStats();
}

function focusEstimateRow(id, action = 'menu') {
  focusFirst(homeButton(`est:${id}:${action}`), $('estimateEmptyCta'), $('homeEstimatesTitle'));
}

function focusAfterRemoval(index) {
  const opens = [...$('estimateList').querySelectorAll('[data-action="open"]')];
  focusFirst(opens[Math.min(index, opens.length - 1)], $('estimateEmptyCta'), $('homeEstimatesTitle'));
}

async function removeEstimate(id) {
  const before = [...$('estimateList').querySelectorAll('[data-action="open"]')].map(b => b.dataset.id);
  const index = Math.max(0, before.indexOf(id));
  const estimate = getEstimate(id);
  const removed = (await deleteEstimate(id)) || estimate;
  refreshEstimates();
  focusAfterRemoval(index);
  const number = removed?.number || '—';
  toast(t('msg_estimate_deleted', { number }), 'ok', {
    action: {
      label: t('toast_undo'),
      run: async () => {
        await restoreEstimate(removed);
        refreshEstimates();
        focusEstimateRow(removed.id, 'open');
        toast(t('msg_estimate_restored', { number }), 'ok');
      },
    },
  });
}

async function runMenuItem(item) {
  const id = _menuId;
  const trigger = _menuTrigger;
  closeEstimateRowMenu();
  const estimate = getEstimate(id);
  if (!estimate) {
    toast(t('msg_estimate_not_found'), 'err');
    refreshEstimates();
    focusFirst($('homeEstimatesTitle'));
    return;
  }
  const status = item.dataset.status;
  if (status) {
    if (isShown(trigger)) trigger.focus();
    const before = [...$('estimateList').querySelectorAll('[data-action="open"]')].map(b => b.dataset.id);
    await setEstimateStatus(id, status);
    refreshEstimates();
    if (homeButton(`est:${id}:menu`)) focusEstimateRow(id);
    else focusAfterRemoval(Math.max(0, before.indexOf(id)));
    toast(t('msg_estimate_status', { number: estimate.number || '—', status: t('est_status_' + status) }), 'ok');
    return;
  }
  const action = item.dataset.menu;
  if (action === 'duplicate') {
    if (isShown(trigger)) trigger.focus();
    const copy = await duplicateEstimate(id);
    refreshEstimates();
    if (copy) {
      focusEstimateRow(copy.id, 'open');
      toast(t('msg_estimate_duplicated', { number: copy.number || '—' }), 'ok');
    }
  } else if (action === 'pdf') {
    if (isShown(trigger)) trigger.focus();
    await exportEstimatePDF(estimate, trigger);
    refreshEstimates();
  } else if (action === 'delete') {
    await removeEstimate(id);
  }
}

function onMenuKeydown(e) {
  const items = menuItems();
  const i = items.indexOf(document.activeElement);
  let next = null;
  if (e.key === 'ArrowDown') next = (i + 1) % items.length;
  else if (e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else if (e.key === 'Tab') {
    e.preventDefault();
    closeEstimateRowMenu({ restoreFocus: true });
    return;
  }
  if (next === null) return;
  e.preventDefault();
  items[next]?.focus();
}

function onEstimateListClick(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  if (action === 'menu') {
    if (isEstimateRowMenuOpen() && _menuTrigger === btn) closeEstimateRowMenu({ restoreFocus: true });
    else openEstimateRowMenu(btn, id);
  } else if (action === 'open') {
    openEstimate(id, { from: btn });
  } else if (action === 'invoice') {
    startInvoiceFromEstimate(id, { from: btn });
  }
}

function loadSnapshot(snap, from) {
  return requestReplaceInvoice(async () => {
    await applyHistorySnapshot(snap);
    toast(snap.imported ? t('msg_history_clone_partial') : t('msg_history_cloned'), 'ok');
  }, { from });
}

function openAllHistory() {
  presetHistoryFilter({ search: $('homeHistorySearch').value, payment: 'all' });
  openHistoryModal();
}

export function setupHome() {
  $('tileNewInvoice').addEventListener('click', (e) => requestNewInvoice({ from: e.currentTarget, keepUnusedNumber: true }));
  $('tileNewEstimate').addEventListener('click', (e) => newEstimate({ from: e.currentTarget }));
  $('estimateEmptyCta').addEventListener('click', (e) => newEstimate({ from: e.currentTarget }));
  $('homeDuplicateLast').addEventListener('click', (e) => requestDuplicateLast({ from: e.currentTarget }));
  $('homeResumeDraft').addEventListener('click', (e) => openInvoiceEditor({ from: e.currentTarget }));
  $('homeResumeEstimate').addEventListener('click', (e) => {
    const id = openEstimateId();
    if (id) openEstimate(id, { from: e.currentTarget });
  });
  $('homeStatsDetails').addEventListener('click', openStatsModal);
  $('homeHistoryAll').addEventListener('click', openAllHistory);
  $('homeHistorySearch').addEventListener('input', renderHomeHistory);
  $('estimateFilter').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn || btn.dataset.filter === _estimateFilter) return;
    _estimateFilter = btn.dataset.filter;
    renderEstimateList();
  });
  $('estimateList').addEventListener('click', onEstimateListClick);
  $('homeHistoryList').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action="load"]');
    const snap = btn && _renderedSnaps[Number(btn.dataset.i)];
    if (snap) loadSnapshot(snap, btn);
  });
  const menu = menuEl();
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('.row-menu-item');
    if (item) runMenuItem(item);
  });
  menu.addEventListener('keydown', onMenuKeydown);
  const home = $('homeView');
  const reposition = () => {
    if (isEstimateRowMenuOpen() && _menuTrigger) positionMenu(_menuTrigger, false);
  };
  home.addEventListener('scroll', () => {
    reposition();
    home.classList.toggle('edge-top', home.scrollTop > 0);
  }, { passive: true });
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);

  onViewChange((view) => {
    closeEstimateRowMenu();
    closeReceivablesLayers();
    if (view === 'home') renderHome();
  });
  onHistoryChange(() => {
    if (currentView() === 'home') renderHome();
  });
  onDayChange(() => {
    if (currentView() === 'home') renderHome();
  });
  onEstimatesChange(() => {
    if (currentView() === 'home') refreshEstimates();
  });
  window.addEventListener('storage', (e) => {
    if (e.storageArea !== localStorage || (e.key !== null && e.key !== HISTORY_KEY)) return;
    if (currentView() === 'home') queueMicrotask(renderHome);
  });
  const historyModal = $('historyModal');
  if (historyModal) {
    new MutationObserver(() => {
      if (!historyModal.classList.contains('open') && currentView() === 'home') renderHome();
    }).observe(historyModal, { attributes: true, attributeFilter: ['class'] });
  }
  new MutationObserver(() => {
    if (currentView() === 'home') renderHome();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
