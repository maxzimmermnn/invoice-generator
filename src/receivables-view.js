import { buyerByName } from './buyers.js';
import { storedDueDays } from './details.js';
import { $, currencySymbol, esc, icon, moneyHtml, todayLocalISO } from './helpers.js';
import { openHistoryModal, presetHistoryFilter, revertSnapshotPayment, revertSnapshotPayments, setSnapshotPayment, setSnapshotPayments } from './history.js';
import { formatUIDate, t } from './i18n.js';
import { applyInvoiceDraft, markInvoiceExported, requestReplaceInvoice } from './invoice.js';
import { layer } from './layers.js';
import { closeModal, openModal } from './modals.js';
import { computeReceivables, legacyPayments, snapshotInvoiceDate, snapshotKey, unknownEntries } from './receivables.js';
import { state } from './state.js';
import { toast } from './toast.js';
import { fmt } from './utils.js';

const LIST_LIMIT = 8;
const LEGACY_CUTOFF_DAYS = 30;
const LAYER_GAP = 6;
const LAYER_MARGIN = 8;
const DAY_MS = 86400000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILTERS = ['open', 'overdue', 'paid'];
const BUCKET_LABELS = { '1-30': 'recv_bucket_1_30', '31-60': 'recv_bucket_31_60', '61+': 'recv_bucket_61' };

let _filter = 'open';
let _rows = new Map();
let _legacyLaterKeys = null;
let _menuKey = null;
let _menuTrigger = null;
let _popKey = null;
let _popTrigger = null;
let _popTabbing = false;

const money = (n, currency) => `${fmt(n)} ${currencySymbol(currency || 'EUR')}`.trim();
const paymentOf = (row) => row?.state?.payment ?? row?.snap?.payment ?? null;
const plural = (key, n, vars = {}) => t(n === 1 ? `${key}_one` : key, { n: String(n), ...vars });

function context() {
  return { today: todayLocalISO(), dueDays: storedDueDays() };
}

function compute() {
  const { today, dueDays } = context();
  return computeReceivables(state.history || [], today, { dueDays });
}

function shiftISO(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return todayLocalISO(new Date(y, m - 1, d + days));
}

function daysBetween(from, to) {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS);
}

function rowsFor(r, filter) {
  if (filter === 'paid') return r.rows.paid || [];
  if (filter === 'overdue') return r.rows.overdue || [];
  return r.rows.open || [];
}

function isShown(el) {
  return !!el && el.isConnected && el.getClientRects().length > 0;
}

function focusFirst(...candidates) {
  const el = candidates.find(isShown);
  el?.focus();
  return el || null;
}

function rowButton(key, action) {
  return $('recvList')?.querySelector(`[data-return-key="${CSS.escape(`recv:${key}:${action}`)}"]`) || null;
}

function focusFallback() {
  return focusFirst($('recvEmptyTitle'), $('homeReceivablesTitle'));
}

function rowNumber(row) {
  return row?.snap?.number || '—';
}

function dueText(row) {
  const s = row.state;
  const kind = s.kind;
  if (kind === 'paid') {
    const at = paymentOf(row)?.paidAt;
    return at ? t('recv_paid_on', { date: formatUIDate(at) }) : t('pay_status_paid');
  }
  if (kind === 'void') {
    const at = paymentOf(row)?.voidedAt;
    return at ? t('recv_voided_on', { date: formatUIDate(at) }) : t('pay_status_void');
  }
  if (kind === 'overdue') return plural('recv_overdue_days', s.daysOverdue);
  if (!s.daysUntilDue) return t('recv_due_today');
  return s.daysUntilDue === 1 ? t('recv_due_in_one') : t('recv_due_in', { n: String(s.daysUntilDue) });
}

function rowHtml(row, i) {
  const kind = row.state.kind;
  const key = esc(row.key);
  const number = rowNumber(row);
  const overdue = kind === 'overdue';
  const live = kind === 'open' || overdue;
  const badge = overdue ? `<span class="status-pill pay-overdue">${esc(t('pay_status_overdue'))}</span>` : '';
  const due = `<span class="recv-due${overdue ? ' is-overdue' : ''}">${esc(dueText(row))}</span>`;
  const sub = [];
  if (live && row.state.due) sub.push(formatUIDate(row.state.due));
  if (live && row.state.dueEstimated) sub.push(t('recv_due_estimated'));
  const subLine = sub.map(text => `<span class="c-sub">${esc(text)}</span>`).join('');
  const paid = live
    ? `<button type="button" class="link-plain recv-paid-btn" data-action="paid" data-key="${key}"
              data-return-key="recv:${key}:paid" aria-haspopup="dialog" aria-expanded="false" aria-controls="recvPaidPopover"
              aria-label="${esc(t('aria_recv_paid', { number }))}">${esc(t('recv_action_paid'))}</button>`
    : '';
  return `<li class="home-row recv-grid${overdue ? ' is-overdue' : ''}" data-key="${key}">
    <div class="c-num" id="recvRowNum${i}" title="${esc(number)}">${esc(number)}</div>
    <div class="c-party"><span class="c-buyer">${esc(row.snap.buyerName || '—')}</span></div>
    <div class="c-amount num money">${esc(money(row.state.amount ?? row.snap.total, row.state.currency || row.snap.currency))}</div>
    <div class="c-due"><span class="recv-due-line">${badge}${due}</span>${subLine}</div>
    <div class="c-actions">
      ${paid}
      <button type="button" class="${live ? 'link-muted' : 'link-plain'}" data-action="open" data-key="${key}"
              data-return-key="recv:${key}:open" aria-label="${esc(t('aria_recv_open', { number }))}">${esc(t('recv_action_open'))}</button>
      <button type="button" class="row-more recv-menu-btn" data-action="menu" data-key="${key}"
              data-return-key="recv:${key}:menu" aria-haspopup="menu" aria-expanded="false" aria-controls="recvRowMenu"
              aria-label="${esc(t('aria_recv_menu', { number }))}">${icon('ellipsis')}</button>
    </div>
  </li>`;
}

function kpiHtml(cur) {
  const overdue = cur.overdueCount > 0;
  const overdueSub = overdue
    ? `${plural('recv_kpi_count', cur.overdueCount)} · ${plural('recv_kpi_oldest', cur.oldestOverdueDays)}`
    : '';
  return `<dl class="recv-kpis">
      <div class="recv-kpi">
        <dt>${esc(t('recv_kpi_open'))}</dt>
        <dd><span class="recv-kpi-sum money">${esc(money(cur.openSum, cur.currency))}</span>
          <span class="recv-kpi-sub">${esc(plural('recv_kpi_count', cur.openCount))}</span></dd>
      </div>
      <div class="recv-kpi${overdue ? ' is-overdue' : ''}">
        <dt>${esc(t('recv_kpi_overdue'))}</dt>
        <dd><span class="recv-kpi-sum${overdue ? ' money' : ''}">${esc(overdue ? money(cur.overdueSum, cur.currency) : t('recv_kpi_none'))}</span>
          ${overdueSub ? `<span class="recv-kpi-sub">${esc(overdueSub)}</span>` : ''}</dd>
      </div>
    </dl>`;
}

function bucketValueHtml(bucket, currency) {
  return esc(t('recv_bucket_value', { count: String(bucket.count) })).replace('{sum}', () => moneyHtml(money(bucket.sum, currency)));
}

function agingHtml(cur, i) {
  if (!(cur.overdueCount > 0)) return '';
  const buckets = cur.buckets || [];
  const segs = buckets.map((b, j) => b.sum > 0 || b.count > 0
    ? `<span class="recv-seg recv-seg-${j + 1}" style="flex-grow:${Math.max(Number(b.sum) || 0, 0.0001)}"></span>`
    : '').join('');
  const legend = buckets.map((b, j) => `<li>
        <span class="recv-swatch recv-seg-${j + 1}" aria-hidden="true"></span>
        <span class="recv-bucket-label">${esc(t(BUCKET_LABELS[b.id] || 'recv_bucket_61'))}</span>
        <span class="recv-bucket-value">${bucketValueHtml(b, cur.currency)}</span>
      </li>`).join('');
  return `<div class="recv-aging">
      <div class="recv-aging-label" id="recvAgingLabel${i}">${esc(t('recv_aging_label'))}</div>
      <div class="recv-aging-bar" aria-hidden="true">${segs}</div>
      <ul class="recv-aging-legend" role="list" aria-labelledby="recvAgingLabel${i}">${legend}</ul>
    </div>`;
}

function renderSummary(currencies) {
  const el = $('recvSummary');
  const list = currencies || [];
  el.hidden = list.length === 0;
  el.innerHTML = list.map((cur, i) => `<div class="recv-cur">${kpiHtml(cur)}${agingHtml(cur, i)}</div>`).join('');
}

function renderLegacy(count) {
  const box = $('recvLegacy');
  const show = count > 0 && (!_legacyLaterKeys || unknownEntries(state.history || []).some(s => !_legacyLaterKeys.has(snapshotKey(s))));
  if (!show && box.contains(document.activeElement)) focusFirst($('homeReceivablesTitle'));
  box.hidden = !show;
  if (!show) return;
  $('recvLegacyTitle').textContent = plural('recv_legacy_title', count);
  const cutoff = $('recvLegacyCutoff');
  const today = todayLocalISO();
  cutoff.max = today;
  if (!ISO_DATE.test(cutoff.value)) cutoff.value = shiftISO(today, -LEGACY_CUTOFF_DAYS);
}

function renderFilter(r) {
  $('recvFilter').hidden = FILTERS.every(filter => rowsFor(r, filter).length === 0);
  document.querySelectorAll('#recvFilter button[data-filter]').forEach(btn => {
    const filter = btn.dataset.filter;
    btn.setAttribute('aria-pressed', String(filter === _filter));
    btn.querySelector('.home-filter-count').textContent = String(rowsFor(r, filter).length);
  });
}

function renderEmpty(empty) {
  $('recvEmpty').hidden = !empty;
  $('recvTable').hidden = empty;
  if (!empty) return;
  $('recvEmptyTitle').textContent = t(`recv_empty_${_filter}_title`);
  $('recvEmptyBody').textContent = t(`recv_empty_${_filter}_body`);
}

export function renderReceivables() {
  const list = $('recvList');
  if (!list) return;
  const active = document.activeElement;
  const focusKey = list.contains(active) ? active.dataset.returnKey : null;
  const r = compute();
  _rows = new Map();
  for (const kind of ['open', 'overdue', 'paid', 'void']) {
    for (const row of r.rows[kind] || []) _rows.set(row.key, row);
  }
  $('recvHistoryOff').hidden = state.historyEnabled !== false;
  renderSummary(r.currencies);
  renderLegacy(r.unknownCount || 0);
  renderFilter(r);
  const all = rowsFor(r, _filter);
  renderEmpty(all.length === 0);
  list.innerHTML = all.slice(0, LIST_LIMIT).map(rowHtml).join('');
  const more = $('recvAll');
  more.hidden = all.length === 0;
  more.textContent = t('recv_show_all', { n: String(all.length) });
  if (focusKey) {
    const again = list.querySelector(`[data-return-key="${CSS.escape(focusKey)}"]`);
    if (again) again.focus();
    else focusFallback();
  }
  syncLayers();
}

function syncLayers() {
  if (_menuKey && isRecvRowMenuOpen()) {
    const trigger = rowButton(_menuKey, 'menu');
    if (trigger && _rows.has(_menuKey)) {
      _menuTrigger = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      configureMenu(_rows.get(_menuKey));
      placeLayer('recvRowMenu', trigger, false);
    } else {
      closeRowMenu();
    }
  }
  if (_popKey && isPaidPopoverOpen()) {
    const trigger = rowButton(_popKey, 'paid');
    if (trigger) {
      _popTrigger = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      placeLayer('recvPaidPopover', trigger, false);
    } else {
      const inside = $('recvPaidPopover').contains(document.activeElement);
      closePaidPopover();
      if (inside) focusFallback();
    }
  }
}

function placeLayer(id, trigger, fresh) {
  const el = $(id);
  const r = trigger.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  let left = r.right - w;
  left = Math.max(LAYER_MARGIN, Math.min(left, window.innerWidth - w - LAYER_MARGIN));
  let top = r.bottom + LAYER_GAP;
  const flipped = top + h > window.innerHeight - LAYER_MARGIN && r.top - h - LAYER_GAP >= LAYER_MARGIN;
  if (flipped) top = r.top - h - LAYER_GAP;
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  if (fresh) {
    el.style.transformOrigin = `${r.left + r.width / 2 - left}px ${flipped ? '100%' : '0'}`;
    layer(id).motion.set({ y: flipped ? 4 : -4 });
  }
}

function showLayer(id, trigger) {
  const L = layer(id);
  const wasOpen = L.open;
  L.show();
  placeLayer(id, trigger, !wasOpen);
  if (!wasOpen) L.show();
}

export function isRecvRowMenuOpen() {
  return !!$('recvRowMenu') && layer('recvRowMenu').open;
}

function isPaidPopoverOpen() {
  return !!$('recvPaidPopover') && layer('recvPaidPopover').open;
}

export function isReceivablesLayerOpen() {
  return isRecvRowMenuOpen() || isPaidPopoverOpen();
}

function menuItems() {
  return [...$('recvRowMenu').querySelectorAll('.row-menu-item')].filter(b => !b.hidden && !b.disabled);
}

function configureMenu(row) {
  const kind = row.state.kind;
  const menu = $('recvRowMenu');
  menu.setAttribute('aria-label', t('aria_recv_menu', { number: rowNumber(row) }));
  menu.querySelector('[data-menu="void"]').hidden = !(kind === 'open' || kind === 'overdue');
  menu.querySelector('[data-menu="reopen"]').hidden = !(kind === 'paid' || kind === 'void');
}

function openRowMenu(trigger, key) {
  const row = _rows.get(key);
  if (!row) {
    toast(t('msg_recv_missing'), 'err');
    renderReceivables();
    return;
  }
  closePaidPopover();
  if (_menuTrigger && _menuTrigger !== trigger) _menuTrigger.setAttribute('aria-expanded', 'false');
  _menuKey = key;
  _menuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  configureMenu(row);
  showLayer('recvRowMenu', trigger);
  menuItems()[0]?.focus();
}

function closeRowMenu({ restoreFocus = false } = {}) {
  if (!isRecvRowMenuOpen()) return false;
  layer('recvRowMenu').hide();
  const trigger = _menuTrigger;
  _menuTrigger = null;
  _menuKey = null;
  if (trigger) {
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && isShown(trigger)) trigger.focus();
  }
  return true;
}

function setPaidError(key, vars) {
  const err = $('recvPaidError');
  const input = $('recvPaidDate');
  if (!key) {
    err.hidden = true;
    err.textContent = '';
    input.removeAttribute('aria-invalid');
    return;
  }
  err.textContent = t(key, vars);
  err.hidden = false;
  input.setAttribute('aria-invalid', 'true');
}

export function openPaidPopover(key, trigger) {
  const row = _rows.get(key);
  if (!row) {
    toast(t('msg_recv_missing'), 'err');
    renderReceivables();
    return;
  }
  closeRowMenu();
  if (_popTrigger && _popTrigger !== trigger) _popTrigger.setAttribute('aria-expanded', 'false');
  _popKey = key;
  _popTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  const today = todayLocalISO();
  const input = $('recvPaidDate');
  const invoiceDate = ISO_DATE.test(row.snap.date || '') ? row.snap.date : '';
  input.min = invoiceDate && invoiceDate <= today ? invoiceDate : '';
  input.max = today;
  input.value = today;
  $('recvPaidSub').textContent = `${rowNumber(row)} · ${row.snap.buyerName || '—'}`;
  setPaidError(null);
  showLayer('recvPaidPopover', trigger);
  input.focus();
}

function closePaidPopover({ restoreFocus = false } = {}) {
  if (!isPaidPopoverOpen()) return false;
  layer('recvPaidPopover').hide();
  const trigger = _popTrigger;
  _popTrigger = null;
  _popKey = null;
  if (trigger) {
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && isShown(trigger)) trigger.focus();
  }
  return true;
}

export function closeReceivablesLayers({ restoreFocus = false } = {}) {
  const menu = closeRowMenu({ restoreFocus });
  const pop = closePaidPopover({ restoreFocus });
  return menu || pop;
}

function visibleKeys() {
  return [...$('recvList').querySelectorAll('li[data-key]')].map(li => li.dataset.key);
}

function focusAfterChange(key, before, action) {
  if (focusFirst(rowButton(key, action), rowButton(key, 'open'))) return;
  const index = Math.max(0, before.indexOf(key));
  const after = visibleKeys();
  if (after.length) {
    const next = after[Math.min(index, after.length - 1)];
    if (focusFirst(rowButton(next, action), rowButton(next, 'open'))) return;
  }
  focusFallback();
}

function focusRestored(key) {
  if (focusFirst(rowButton(key, 'paid'), rowButton(key, 'open'))) return;
  const active = document.activeElement;
  if (!active || active === document.body || !active.isConnected) focusFallback();
}

async function changeStatus(key, payment, msgKey, action) {
  const row = _rows.get(key);
  const number = rowNumber(row);
  const before = visibleKeys();
  const buyerName = row?.snap?.buyerName;
  const { ok, previous } = (await setSnapshotPayment(key, payment)) || {};
  renderReceivables();
  if (!ok) {
    focusFallback();
    toast(t('msg_recv_missing'), 'err');
    return;
  }
  focusAfterChange(key, before, action);
  toast(t(msgKey, { number }), 'ok', {
    action: {
      label: t('toast_undo'),
      run: async () => {
        const undo = (await revertSnapshotPayment({ key, applied: payment, previous, number: row?.snap?.number, buyerName })) || {};
        renderReceivables();
        if (!undo.ok) {
          focusFallback();
          toast(t('msg_recv_missing'), 'err');
          return;
        }
        focusRestored(key);
      },
    },
  });
}

function confirmPaid() {
  const key = _popKey;
  const row = _rows.get(key);
  if (!row) {
    closePaidPopover();
    renderReceivables();
    focusFallback();
    toast(t('msg_recv_missing'), 'err');
    return;
  }
  const input = $('recvPaidDate');
  const value = input.value;
  const today = todayLocalISO();
  const invoiceDate = ISO_DATE.test(row.snap.date || '') ? row.snap.date : '';
  let error = null;
  if (!ISO_DATE.test(value)) error = ['recv_paid_err_empty'];
  else if (invoiceDate && invoiceDate <= today && value < invoiceDate) error = ['recv_paid_err_before', { date: formatUIDate(invoiceDate) }];
  else if (value > today) error = ['recv_paid_err_future'];
  if (error) {
    setPaidError(...error);
    input.focus();
    return;
  }
  closePaidPopover();
  changeStatus(key, { status: 'paid', paidAt: value }, 'msg_recv_paid', 'paid');
}

function runMenuItem(item) {
  const key = _menuKey;
  const trigger = _menuTrigger;
  closeRowMenu();
  if (isShown(trigger)) trigger.focus();
  if (!_rows.has(key)) {
    renderReceivables();
    focusFallback();
    toast(t('msg_recv_missing'), 'err');
    return;
  }
  if (item.dataset.menu === 'void') {
    changeStatus(key, { status: 'void', voidedAt: todayLocalISO() }, 'msg_recv_void', 'menu');
  } else if (item.dataset.menu === 'reopen') {
    changeStatus(key, { status: 'open' }, 'msg_recv_reopened', 'menu');
  }
}

function snapshotDraft(snap) {
  const f = snap.form || {};
  const exported = !snap.imported && snap.status !== 'draft';
  const date = ISO_DATE.test(f.date || '') ? f.date : (ISO_DATE.test(snap.date || '') ? snap.date : '');
  const due = ISO_DATE.test(f.due || '') ? f.due : '';
  const gap = date && due ? daysBetween(date, due) : NaN;
  const buyer = f.buyer || {};
  return {
    buyer,
    buyerId: buyerByName(buyer.name)?.id || '',
    items: f.items || [],
    number: f.number ?? snap.number ?? '',
    date,
    delivery: f.delivery || '',
    deliveryEnd: f.deliveryEnd || '',
    dueDays: Number.isFinite(gap) && gap >= 0 ? gap : storedDueDays(),
    currency: f.currency || snap.currency || '',
    mode: f.taxmode || 'S',
    project: f.project || '',
    category: f.category || '',
    note: '',
    usageRights: f.usageRights || '',
    estimateRef: f.estimateRef || snap.estimateRef || null,
    invoiceLang: f.invoiceLang || '',
    font: f.font,
    layout: f.layout,
    texts: exported
      ? { intro: f.intro, payment_note: f.paymentNote, greeting: f.greeting, signature: f.signature, footnote: f.footnote }
      : undefined,
  };
}

export async function openSnapshotUnchanged(snap, from) {
  await requestReplaceInvoice(async () => {
    await applyInvoiceDraft(snapshotDraft(snap));
    markInvoiceExported();
  }, { from });
}

function onListClick(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const key = btn.dataset.key;
  const action = btn.dataset.action;
  if (action === 'paid') {
    if (isPaidPopoverOpen() && _popTrigger === btn) closePaidPopover({ restoreFocus: true });
    else openPaidPopover(key, btn);
  } else if (action === 'menu') {
    if (isRecvRowMenuOpen() && _menuTrigger === btn) closeRowMenu({ restoreFocus: true });
    else openRowMenu(btn, key);
  } else if (action === 'open') {
    const row = _rows.get(key);
    if (!row) {
      renderReceivables();
      focusFallback();
      toast(t('msg_recv_missing'), 'err');
      return;
    }
    openSnapshotUnchanged(row.snap, btn);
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
    closeRowMenu({ restoreFocus: true });
    return;
  }
  if (next === null) return;
  e.preventDefault();
  items[next]?.focus();
}

function onPopoverKeydown(e) {
  if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    confirmPaid();
  } else if (e.key === 'Tab') {
    _popTabbing = true;
    setTimeout(() => { _popTabbing = false; });
  }
}

function onPopoverFocusOut(e) {
  if (!isPaidPopoverOpen()) return;
  const to = e.relatedTarget;
  if (to && $('recvPaidPopover').contains(to)) return;
  if (!_popTabbing) return;
  _popTabbing = false;
  closePaidPopover({ restoreFocus: true });
}

function onDocumentClick(e) {
  if (isRecvRowMenuOpen() && !e.target.closest('#recvRowMenu') && !e.target.closest('.recv-menu-btn')) {
    closeRowMenu();
  }
  if (isPaidPopoverOpen() && !e.target.closest('#recvPaidPopover') && !e.target.closest('.recv-paid-btn')) {
    const active = document.activeElement;
    const lost = !active || active === document.body || $('recvPaidPopover').contains(active);
    closePaidPopover({ restoreFocus: lost });
  }
}

function reposition() {
  if (isRecvRowMenuOpen() && _menuTrigger) placeLayer('recvRowMenu', _menuTrigger, false);
  if (isPaidPopoverOpen() && _popTrigger) placeLayer('recvPaidPopover', _popTrigger, false);
}

function legacyCutoff() {
  const input = $('recvLegacyCutoff');
  if (!ISO_DATE.test(input.value)) input.value = shiftISO(todayLocalISO(), -LEGACY_CUTOFF_DAYS);
  return input.value;
}

async function applyLegacy(paidKeys) {
  const { today, dueDays } = context();
  const changes = legacyPayments(unknownEntries(state.history || []), { cutoff: legacyCutoff(), paidKeys, today, dueDays }) || [];
  if (changes.length === 0) {
    renderReceivables();
    focusFallback();
    return;
  }
  const snaps = new Map(unknownEntries(state.history || []).map(s => [snapshotKey(s), s]));
  const results = ((await setSnapshotPayments(changes)) || []).filter(r => r && r.ok !== false);
  renderReceivables();
  focusFirst($('recvList').querySelector('button[data-action]'), $('recvEmptyTitle'), $('homeReceivablesTitle'));
  if (results.length === 0) {
    toast(t('msg_recv_missing'), 'err');
    return;
  }
  const done = new Set(results.map(r => r.key));
  const applied = changes.filter(c => done.has(c.key));
  const paid = applied.filter(c => c.payment?.status === 'paid').length;
  toast(t('msg_recv_legacy_done', { paid: String(paid), open: String(applied.length - paid) }), 'ok', {
    action: {
      label: t('toast_undo'),
      run: async () => {
        const appliedByKey = new Map(changes.map(c => [c.key, c.payment]));
        const reverted = await revertSnapshotPayments(results.map(r => ({
          key: r.key, applied: appliedByKey.get(r.key), previous: r.previous ?? null,
          number: snaps.get(r.key)?.number, buyerName: snaps.get(r.key)?.buyerName,
        })));
        if (!reverted.some(x => x.ok)) toast(t('msg_recv_missing'), 'err');
        renderReceivables();
        const active = document.activeElement;
        if (!active || active === document.body || !active.isConnected) {
          focusFirst($('recvLegacyApply'), $('homeReceivablesTitle'));
        }
      },
    },
  });
}

function legacyBoxes() {
  return [...$('recvLegacyList').querySelectorAll('input[type="checkbox"]')];
}

function updateLegacyToggle() {
  const boxes = legacyBoxes();
  const all = boxes.length > 0 && boxes.every(b => b.checked);
  const btn = $('recvLegacyAll');
  btn.textContent = t(all ? 'recv_legacy_none' : 'recv_legacy_all');
  btn.dataset.check = all ? 'none' : 'all';
}

function openLegacyModal() {
  const entries = unknownEntries(state.history || []);
  const cutoff = legacyCutoff();
  $('recvLegacyList').innerHTML = entries.map((snap, i) => {
    const key = snapshotKey(snap);
    const number = snap.number || '—';
    const checked = (snapshotInvoiceDate(snap) || '') < cutoff ? ' checked' : '';
    return `<li><label class="convert-item recv-legacy-item">
        <input type="checkbox" value="${esc(key)}"${checked} aria-label="${esc(t('aria_recv_legacy_item', { number }))}" aria-describedby="recvLegacyItem${i}">
        <span class="recv-legacy-num">${esc(number)}</span>
        <span class="convert-desc" id="recvLegacyItem${i}">${esc(snap.buyerName || '—')} · ${esc(formatUIDate(snap.date) || '—')}</span>
        <span class="convert-amount money">${esc(money(snap.total, snap.currency))}</span>
      </label></li>`;
  }).join('');
  updateLegacyToggle();
  openModal($('recvLegacyModal'));
}

export function closeLegacyModal() {
  closeModal($('recvLegacyModal'));
}

async function saveLegacyModal() {
  const paidKeys = legacyBoxes().filter(b => b.checked).map(b => b.value);
  closeLegacyModal();
  await applyLegacy(paidKeys);
}

function openAll() {
  presetHistoryFilter({ search: '', period: 'all', payment: _filter });
  openHistoryModal();
}

export function setupReceivables() {
  $('recvFilter').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn || !FILTERS.includes(btn.dataset.filter) || btn.dataset.filter === _filter) return;
    _filter = btn.dataset.filter;
    closeReceivablesLayers();
    renderReceivables();
  });
  $('recvList').addEventListener('click', onListClick);
  $('recvAll').addEventListener('click', openAll);

  const menu = $('recvRowMenu');
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('.row-menu-item');
    if (item) runMenuItem(item);
  });
  menu.addEventListener('keydown', onMenuKeydown);

  const pop = $('recvPaidPopover');
  pop.addEventListener('keydown', onPopoverKeydown);
  pop.addEventListener('focusout', onPopoverFocusOut);
  $('recvPaidConfirm').addEventListener('click', confirmPaid);
  $('recvPaidCancel').addEventListener('click', () => closePaidPopover({ restoreFocus: true }));
  $('recvPaidDate').addEventListener('input', () => setPaidError(null));

  $('recvLegacyApply').addEventListener('click', () => applyLegacy(undefined));
  $('recvLegacyReview').addEventListener('click', openLegacyModal);
  $('recvLegacyLater').addEventListener('click', () => {
    _legacyLaterKeys = new Set(unknownEntries(state.history || []).map(snapshotKey));
    $('recvLegacy').hidden = true;
    focusFirst($('homeReceivablesTitle'));
  });
  $('recvLegacyAll').addEventListener('click', () => {
    const check = $('recvLegacyAll').dataset.check !== 'none';
    legacyBoxes().forEach(b => { b.checked = check; });
    updateLegacyToggle();
  });
  $('recvLegacyList').addEventListener('change', updateLegacyToggle);
  $('recvLegacySave').addEventListener('click', saveLegacyModal);
  $('recvLegacyCancel').addEventListener('click', closeLegacyModal);
  $('recvLegacyClose').addEventListener('click', closeLegacyModal);
  $('recvLegacyModal').addEventListener('click', (e) => {
    if (e.target === $('recvLegacyModal')) closeLegacyModal();
  });

  document.addEventListener('click', onDocumentClick);
  $('homeView').addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);
}
