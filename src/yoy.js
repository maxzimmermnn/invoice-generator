import { $, esc, parseMoneyInput } from './helpers.js';
import { t } from './i18n.js';
import { closeModal, openModal } from './modals.js';
import { state, YOY_DATA_KEY, YOY_ENABLED_KEY } from './state.js';
import { renderStatistics } from './stats-view.js';
import { store } from './storage.js';
import { toast } from './toast.js';
import { round2 } from './utils.js';

export async function loadYoY() {
  try {
    const v = store.get(YOY_ENABLED_KEY);
    state.yoyEnabled = v === 'true';
  } catch (e) {
    console.warn('[erechnung] Failed to load YoY-enabled flag:', e?.message || e);
    state.yoyEnabled = false;
  }
  try {
    const v = store.get(YOY_DATA_KEY);
    state.yoyData = v ? (JSON.parse(v) || {}) : {};
  } catch (e) {
    console.warn('[erechnung] Failed to load YoY data:', e?.message || e);
    state.yoyData = {};
  }
}

export async function persistYoYEnabled() {
  const ok = store.set(YOY_ENABLED_KEY, String(state.yoyEnabled));
  if (!ok) toast(t('msg_save_failed'), 'err');
  return ok;
}

export async function persistYoYData() {
  const ok = store.set(YOY_DATA_KEY, JSON.stringify(state.yoyData));
  if (!ok) toast(t('msg_save_failed'), 'err');
  return ok;
}

async function saveYoYYear(currency, year, monthlyValues) {
  if (!state.yoyData[currency]) state.yoyData[currency] = {};
  if (monthlyValues === null) {
    delete state.yoyData[currency][year];
    if (Object.keys(state.yoyData[currency]).length === 0) {
      delete state.yoyData[currency];
    }
  } else {
    const arr = new Array(12).fill(0);
    for (let i = 0; i < 12; i++) {
      arr[i] = round2(Number(monthlyValues[i]) || 0);
    }
    state.yoyData[currency][year] = arr;
  }
  await persistYoYData();
}

async function setYoYEnabled(v) {
  state.yoyEnabled = !!v;
  await persistYoYEnabled();
  updateYoYToggleButton();
  renderStatistics();
}

export function updateYoYToggleButton() {
  const btn = $('statsYoYToggle');
  if (!btn) return;
  btn.classList.toggle('active', state.yoyEnabled);
  btn.setAttribute('aria-pressed', state.yoyEnabled ? 'true' : 'false');
}

export function openYoYBackfillModal() {
  const modal = $('yoyBackfillModal');
  if (!modal) return;

  const thisYear = new Date().getFullYear();
  const yearSel = $('yoyBackfillYear');
  yearSel.innerHTML = '';
  for (let y = thisYear - 1; y >= thisYear - 5; y--) {
    yearSel.insertAdjacentHTML('beforeend', `<option value="${y}">${y}</option>`);
  }
  yearSel.value = String(thisYear - 1);

  const curSel = $('yoyBackfillCurrency');
  const cursInHistory = new Set();
  for (const s of state.history) cursInHistory.add(s.currency || 'EUR');
  if (cursInHistory.size === 0) cursInHistory.add('EUR');
  curSel.innerHTML = '';
  for (const cur of cursInHistory) {
    curSel.insertAdjacentHTML('beforeend', `<option value="${esc(cur)}">${esc(cur)}</option>`);
  }

  const repopulate = () => {
    const cur = curSel.value;
    const yr = Number(yearSel.value);
    const arr = (state.yoyData[cur] && state.yoyData[cur][yr]) || new Array(12).fill(0);
    for (let i = 0; i < 12; i++) {
      const inp = $(`yoyMonth_${i}`);
      if (inp) inp.value = arr[i] ? String(arr[i]) : '';
    }
  };
  curSel.onchange = repopulate;
  yearSel.onchange = repopulate;
  repopulate();

  openModal(modal);
}

export function closeYoYBackfillModal() {
  const modal = $('yoyBackfillModal');
  if (!modal) return;
  closeModal(modal);
}

async function saveYoYBackfill() {
  const cur = $('yoyBackfillCurrency').value.trim().toUpperCase() || 'EUR';
  const yr = Number($('yoyBackfillYear').value);
  if (!yr || yr < 1900 || yr > 2200) { toast(t('msg_yoy_invalid_year'), 'err'); return; }
  const values = [];
  let anyNonZero = false;
  for (let i = 0; i < 12; i++) {
    const inp = $(`yoyMonth_${i}`);
    const v = parseMoneyInput(inp && inp.value);
    if (v < 0) { toast(t('msg_yoy_invalid_value'), 'err'); return; }
    values.push(v);
    if (v > 0) anyNonZero = true;
  }
  if (!anyNonZero) {
    await saveYoYYear(cur, yr, null);
    toast(t('msg_yoy_cleared'), 'ok');
  } else {
    await saveYoYYear(cur, yr, values);
    toast(t('msg_yoy_saved'), 'ok');
  }
  closeYoYBackfillModal();
  renderStatistics();
}

export function setupYoy() {
  $('statsYoYToggle').addEventListener('click', () => setYoYEnabled(!state.yoyEnabled));
  $('yoyBackfillOpen').addEventListener('click', openYoYBackfillModal);
  $('yoyBackfillCancel').addEventListener('click', closeYoYBackfillModal);
  $('yoyBackfillSave').addEventListener('click', saveYoYBackfill);
  $('yoyBackfillModal').addEventListener('click', (e) => {
    if (e.target === $('yoyBackfillModal')) closeYoYBackfillModal();
  });
}
