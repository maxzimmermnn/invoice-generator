import { defaultVatForCountry } from './countries.js';
import { formDeposit, isEstimateOpen } from './estimate-editor.js';
import { estimateTotals } from './estimates.js';
import { $, currencySymbol, esc, icon, parseMoney, parseQuantity } from './helpers.js';
import { t } from './i18n.js';
import { schedulePreviewRender } from './preview.js';
import { state } from './state.js';
import { computeTotals } from './totals.js';
import { fmt, round2 } from './utils.js';

const ENTER_ADDS_ROW_FIELDS = ['desc', 'price', 'vat'];

export function itemAmount(v, fallback) {
  const n = Number(v);
  return round2(Number.isFinite(n) ? n : fallback);
}

export function addItem(data = {}) {
  const item = {
    id: crypto.randomUUID(),
    desc: data.desc || '',
    qty: itemAmount(data.qty, 1),
    unit: data.unit || 'C62',
    price: itemAmount(data.price, 0),
    vat: data.vat ?? defaultVatForCountry(state.seller.country),
  };
  state.items.push(item);
  renderItems();
}

function addItemAfter(idx, data = {}) {
  const item = {
    id: crypto.randomUUID(),
    desc: data.desc || '',
    qty: itemAmount(data.qty, 1),
    unit: data.unit || 'C62',
    price: itemAmount(data.price, 0),
    vat: data.vat ?? defaultVatForCountry(state.seller.country),
  };
  state.items.splice(idx + 1, 0, item);
  renderItems();
  return item.id;
}

export function applyCountryDefaultVat() {
  const rate = defaultVatForCountry(state.seller.country);
  if (!state.items.length) return;
  let changed = false;
  for (const it of state.items) {
    if (Number(it.vat) !== rate) { it.vat = rate; changed = true; }
  }
  if (changed) renderItems();
}

const REMOVE_CONFIRM_TIMEOUT_MS = 3000;
export let _removeConfirmBtn = null;
let _removeConfirmTimer = null;
function _removeLabel(btn, key) {
  const line = btn.dataset.line;
  return t(key) + (line ? ' · ' + line : '');
}
export function resetRemoveConfirm() {
  if (_removeConfirmTimer) { clearTimeout(_removeConfirmTimer); _removeConfirmTimer = null; }
  const btn = _removeConfirmBtn;
  _removeConfirmBtn = null;
  if (btn && btn.isConnected) {
    btn.classList.remove('confirming');
    btn.innerHTML = icon('x');
    btn.setAttribute('aria-label', _removeLabel(btn, 'aria_remove_item'));
  }
}
function armRemoveConfirm(btn) {
  if (_removeConfirmBtn && _removeConfirmBtn !== btn) resetRemoveConfirm();
  _removeConfirmBtn = btn;
  btn.classList.add('confirming');
  btn.textContent = t('item_remove_confirm_text');
  btn.setAttribute('aria-label', _removeLabel(btn, 'aria_remove_confirm'));
  if (_removeConfirmTimer) clearTimeout(_removeConfirmTimer);
  _removeConfirmTimer = setTimeout(resetRemoveConfirm, REMOVE_CONFIRM_TIMEOUT_MS);
}

const VAT_SELECT_RATES = [0, 7, 19, 20, 21];

function markAmountInvalid(el, invalid) {
  el.classList.toggle('invalid', invalid);
  if (invalid) {
    el.setAttribute('aria-invalid', 'true');
    el.title = t('err_number_invalid');
  } else {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('title');
  }
}

function stepQty(input, dir) {
  const cur = parseQuantity(input.value);
  const base = Number.isFinite(cur) ? cur : 0;
  const next = dir > 0 ? Math.floor(base) + 1 : Math.ceil(base) - 1;
  input.value = String(Math.max(0, next));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function renderItems() {
  const container = $('items');
  if (!container) return;
  container.innerHTML = '';

  const empty = state.items.length === 0;
  const head = document.getElementById('itemsHead');
  const emptyCard = document.getElementById('itemsEmpty');
  const addBtn = document.getElementById('addItem');
  const totalsBlock = document.querySelector('.totals-block');
  if (head) head.hidden = empty;
  if (emptyCard) emptyCard.hidden = !empty;
  if (addBtn) addBtn.hidden = empty;
  if (totalsBlock) totalsBlock.hidden = empty;

  for (const it of state.items) {
    const row = document.createElement('div');
    row.className = 'item-row';
    row.dataset.id = it.id;
    const rates = VAT_SELECT_RATES.includes(Number(it.vat))
      ? VAT_SELECT_RATES
      : [...VAT_SELECT_RATES, Number(it.vat)].sort((a, b) => a - b);
    const vatOptions = rates
      .map(r => `<option value="${r}"${Number(it.vat) === r ? ' selected' : ''}>${r}%</option>`)
      .join('');
    const line = esc(t('aria_item_line', { n: state.items.indexOf(it) + 1 }));
    const cap = (key) => `<span class="cell-label">${esc(t(key))}</span>`
      + `<span class="visually-hidden"> · ${line}</span>`;
    row.classList.toggle('is-optional', !!it.optional);
    row.innerHTML = `
      <label class="item-cell cell-desc-wrap">
        ${cap('th_desc')}
        <input type="text" class="cell-desc" data-k="desc" value="${esc(it.desc)}" placeholder="${esc(t('item_placeholder'))}">
      </label>
      <label class="item-cell">
        ${cap('th_price')}
        <input type="text" inputmode="decimal" class="num" data-k="price" value="${esc(it.price)}">
      </label>
      <label class="item-cell">
        ${cap('th_qty')}
        <span class="qty-field">
          <input type="text" inputmode="decimal" class="num" data-k="qty" value="${esc(it.qty)}">
          <span class="qty-step" aria-hidden="true">
            <button type="button" data-qty-step="1" tabindex="-1">${icon('chevron-up')}</button>
            <button type="button" data-qty-step="-1" tabindex="-1">${icon('chevron-down')}</button>
          </span>
        </span>
      </label>
      <label class="item-cell">
        ${cap('th_vat_pct')}
        <select data-k="vat">${vatOptions}</select>
      </label>
      <div class="item-cell">
        ${cap('th_total')}
        <div class="line-total money" data-line-total></div>
      </div>
      <label class="item-cell cell-optional estimate-only">
        <span class="cell-label">${esc(t('f_optional'))}</span>
        <span class="switch">
          <input type="checkbox" data-k="optional"${it.optional ? ' checked' : ''} aria-label="${esc(t('aria_item_optional', { n: state.items.indexOf(it) + 1 }))}">
          <span class="switch-track" aria-hidden="true"><span class="switch-knob"></span></span>
        </span>
      </label>
      <button class="remove" data-remove data-line="${line}" aria-label="${esc(t('aria_remove_item'))} · ${line}">${icon('x')}</button>
    `;
    container.appendChild(row);

    row.querySelector('[data-k="optional"]').addEventListener('change', (ev) => {
      it.optional = ev.target.checked;
      row.classList.toggle('is-optional', it.optional);
      calcTotals();
    });
    row.querySelectorAll('[data-k]:not([data-k="optional"])').forEach(el => {
      const isNumeric = (k) => k === 'qty' || k === 'price' || k === 'vat';
      const isAmount = (k) => k === 'qty' || k === 'price';
      const parseField = () => {
        if (el.tagName === 'SELECT') return Number(el.value);
        return el.dataset.k === 'qty' ? parseQuantity(el.value) : parseMoney(el.value);
      };
      let committed = it[el.dataset.k];
      const commit = () => {
        const k = el.dataset.k;
        if (!isNumeric(k)) return true;
        const empty = isAmount(k) && !el.value.trim();
        const n = empty ? 0 : parseField();
        if (!Number.isFinite(n)) {
          it[k] = committed;
          markAmountInvalid(el, true);
          calcTotals();
          return false;
        }
        it[k] = isAmount(k) ? round2(n) : n;
        committed = it[k];
        if (isAmount(k)) {
          el.value = String(it[k]);
          markAmountInvalid(el, false);
        }
        calcTotals();
        return true;
      };
      el.addEventListener('input', () => {
        const k = el.dataset.k;
        if (isNumeric(k)) {
          const n = parseField();
          if (!Number.isFinite(n)) return;
          it[k] = isAmount(k) ? round2(n) : n;
        } else {
          it[k] = el.value;
        }
        calcTotals();
        updateItemsFreshHint();
      });
      el.addEventListener('change', commit);
      el.addEventListener('keydown', (ev) => {
        if (el.dataset.k !== 'qty') return;
        if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
        ev.preventDefault();
        stepQty(el, ev.key === 'ArrowUp' ? 1 : -1);
      });
      el.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || ev.metaKey || ev.ctrlKey) return;
        if (!ENTER_ADDS_ROW_FIELDS.includes(el.dataset.k)) return;
        ev.preventDefault();
        if (!commit()) return;
        const idx = state.items.findIndex(x => x.id === it.id);
        if (idx < 0) return;
        const newId = addItemAfter(idx);
        const newRow = $('items').querySelector(`.item-row[data-id="${newId}"]`);
        const target = newRow && newRow.querySelector('input[data-k="desc"]');
        if (target) target.focus();
      });
    });
    const qtyInput = row.querySelector('input[data-k="qty"]');
    row.querySelectorAll('[data-qty-step]').forEach(btn => {
      btn.addEventListener('mousedown', ev => ev.preventDefault());
      btn.addEventListener('click', () => {
        stepQty(qtyInput, Number(btn.dataset.qtyStep));
      });
    });

    const removeBtn = row.querySelector('[data-remove]');
    removeBtn.addEventListener('click', () => {
      if (removeBtn.classList.contains('confirming')) {
        resetRemoveConfirm();
        const idx = state.items.findIndex(x => x.id === it.id);
        state.items = state.items.filter(x => x.id !== it.id);
        renderItems();
        const rows = $('items').querySelectorAll('.item-row input[data-k="desc"]');
        const next = rows[Math.min(idx, rows.length - 1)]
          || [$('addFirstLine'), $('addItem')].find(el => el && !el.hidden);
        next?.focus();
      } else {
        armRemoveConfirm(removeBtn);
        removeBtn.focus();
      }
    });
  }
  calcTotals();
  updateItemsFreshHint();
  schedulePreviewRender();
}

export function updateItemsFreshHint() {
  const hint = document.getElementById('itemsFreshHint');
  if (!hint) return;
  const fresh = state.items.length === 1
    && !(state.items[0].desc || '').trim()
    && (Number(state.items[0].price) || 0) === 0;
  hint.hidden = !(fresh && state.history.length > 0);
}

const TOTAL_ANNOUNCE_DELAY_MS = 900;
let _totalAnnounceTimer = null;
let _lastAnnouncedTotal = null;
function announceTotal(text) {
  const host = document.getElementById('totalsAnnounce');
  if (!host) return;
  if (_lastAnnouncedTotal === null) { _lastAnnouncedTotal = text; return; }
  if (_totalAnnounceTimer) clearTimeout(_totalAnnounceTimer);
  _totalAnnounceTimer = setTimeout(() => {
    _totalAnnounceTimer = null;
    if (text === _lastAnnouncedTotal) return;
    _lastAnnouncedTotal = text;
    host.textContent = t('aria_total_announce', { total: text });
  }, TOTAL_ANNOUNCE_DELAY_MS);
}

function renderEstimateTotalsRows(extras, sym) {
  const optionsRow = document.getElementById('estOptionsRow');
  const depositRow = document.getElementById('estDepositRow');
  const display = document.getElementById('estDepositDisplay');
  const hasOptions = !!extras && extras.optionalItems.length > 0;
  const hasDeposit = !!extras && formDeposit().type !== 'none';
  if (optionsRow) optionsRow.hidden = !hasOptions;
  if (depositRow) depositRow.hidden = !hasDeposit;
  if (hasOptions) $('t_options').textContent = `${fmt(extras.optionsNet)} ${sym}`;
  const deposit = hasDeposit ? `${fmt(extras.depositAmount)} ${sym}` : '';
  if (hasDeposit) $('t_deposit').textContent = deposit;
  if (display) display.textContent = deposit ? '= ' + deposit : '';
}

export function calcTotals() {
  const mode = $('r_taxmode').value;
  const estimate = isEstimateOpen();
  const extras = estimate
    ? estimateTotals({ items: state.items, mode, deposit: formDeposit() })
    : null;
  const { net, tax, grand, groups } = extras ? extras.totals : computeTotals(state.items, mode);

  const sym = currencySymbol($('r_currency')?.value || 'EUR');
  renderEstimateTotalsRows(extras, sym);

  const vatRows = document.getElementById('vatRows');
  if (vatRows) {
    vatRows.innerHTML = Object.values(groups)
      .sort((a, b) => a.rate - b.rate)
      .map(g => `<div class="vat-row"><span>${esc(t('totals_net_at', { rate: String(g.rate) }))}</span><span class="money">${fmt(g.basis)} ${esc(sym)}</span></div>`)
      .join('');
  }

  const taxEl = $('t_tax');
  const totalEl = $('t_total');
  if (taxEl) taxEl.textContent = `${fmt(tax)} ${sym}`;
  if (totalEl) totalEl.textContent = `${fmt(grand)} ${sym}`;

  const taxLabel = $('t_tax_label');
  if (taxLabel) taxLabel.textContent = t('total_tax_' + mode) || t('total_tax_S');

  announceTotal(`${fmt(grand)} ${sym}`);

  const noteEl = $('taxNote');
  const noteBox = document.getElementById('taxNoteBox');
  const noteText = mode === 'S' ? '' : t('rc_note' + (mode === 'AE' ? '' : '_' + mode));
  if (noteEl) noteEl.textContent = noteText;
  if (noteBox) noteBox.hidden = !noteText || state.items.length === 0;

  const itemsHost = document.getElementById('items');
  if (itemsHost) {
    for (const rowEl of itemsHost.querySelectorAll('.item-row')) {
      const it = state.items.find(x => x.id === rowEl.dataset.id);
      const cell = rowEl.querySelector('[data-line-total]');
      if (!it || !cell) continue;
      const lineNet = round2((Number(it.qty) || 0) * (Number(it.price) || 0));
      const lineGross = mode === 'S' ? round2(lineNet * (1 + (Number(it.vat) || 0) / 100)) : lineNet;
      cell.textContent = `${fmt(lineGross)} ${sym}`;
    }
  }

  return { net, tax, grand, groups };
}

export function setupItems() {
  document.getElementById('addItem').addEventListener('click', () => addItem());
  document.getElementById('addFirstLine').addEventListener('click', () => addItem());
}
