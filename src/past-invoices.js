import { buyerById, buyersByName, renderBuyerNamesMemory } from './buyers.js';
import { defaultVatForCountry } from './countries.js';
import { $, esc, parseMoney, todayLocalISO } from './helpers.js';
import { closeHistoryModal, notifyHistoryChange, persistHistory, renderHistoryPicker, updateDuplicateLastVisibility } from './history.js';
import { t } from './i18n.js';
import { updateItemsFreshHint } from './items.js';
import { closeModal, openModal } from './modals.js';
import { trimHistory } from './receivables.js';
import { collectSeller } from './seller.js';
import { HISTORY_LIMIT, state } from './state.js';
import { toast } from './toast.js';
import { round2 } from './utils.js';

function openPastInvoiceModal() {
  const modal = $('pastInvoiceModal');
  if (!modal) return;

  closeHistoryModal();

  $('past_date').value = todayLocalISO();
  $('past_buyer_text').value = '';
  $('past_total').value = '';
  $('past_currency').value = $('r_currency').value || 'EUR';
  $('past_taxmode').value = $('r_taxmode').value || 'S';
  $('past_vat_rate').value = String(defaultVatForCountry(state.seller.country));
  $('past_number').value = '';
  $('past_project').value = '';
  $('past_category').value = '';

  const buyerSel = $('past_buyer_select');
  const placeholder = t('past_field_buyer_select');
  const opts = [`<option value="">${esc(placeholder)}</option>`];
  for (const b of buyersByName()) {
    opts.push(`<option value="${esc(b.id)}">${esc(b.name || '—')}</option>`);
  }
  buyerSel.innerHTML = opts.join('');
  buyerSel.value = '';

  togglePastVatRateVisibility();

  openModal(modal);
}

export function closePastInvoiceModal() {
  const modal = $('pastInvoiceModal');
  if (!modal) return;
  closeModal(modal);
}

function togglePastVatRateVisibility() {
  const mode = $('past_taxmode').value;
  const wrap = $('past_vat_rate_wrap');
  if (!wrap) return;
  wrap.style.display = mode === 'S' ? '' : 'none';
}

function applyPastBuyerSelection() {
  const buyer = buyerById($('past_buyer_select').value);
  if (buyer) $('past_buyer_text').value = buyer.name || '';
}

async function savePastInvoice() {
  const date = $('past_date').value;
  const buyerName = $('past_buyer_text').value.trim();
  const total = parseMoney($('past_total').value);
  const currency = $('past_currency').value || 'EUR';
  const taxmode = $('past_taxmode').value;
  const vatRate = taxmode === 'S' ? (parseMoney($('past_vat_rate').value) || 0) : 0;
  const number = $('past_number').value.trim();
  const project = $('past_project').value.trim();
  const category = $('past_category').value.trim();

  if (!date)         { toast(t('past_err_no_date'), 'err'); return; }
  if (!buyerName)    { toast(t('past_err_no_buyer'), 'err'); return; }
  if (!Number.isFinite(total) || total <= 0) { toast(t('past_err_no_total'), 'err'); return; }

  const gross = round2(total);
  const net = taxmode === 'S' && vatRate > 0 ? round2(gross / (1 + vatRate / 100)) : gross;

  const picked = buyerById($('past_buyer_select').value);
  const buyerData = picked ? { ...structuredClone(picked), name: buyerName } : { name: buyerName };
  delete buyerData.id;

  const snap = {
    v: 1,
    ts: Date.now(),
    imported: true,
    status: 'draft',
    number: number || '',
    date,
    total: gross,
    net,
    tax: round2(gross - net),
    currency,
    buyerName,
    form: {
      seller: collectSeller(),
      buyer: buyerData,
      items: [],
      number,
      date,
      delivery: '',
      deliveryEnd: '',
      due: '',
      project,
      category,
      taxmode,
      currency,
      intro: '', paymentNote: '', greeting: '', signature: '', footnote: '',
      invoiceLang: '', font: '', layout: '',
    },
  };

  state.history = trimHistory([snap, ...state.history], HISTORY_LIMIT, todayLocalISO());
  const kept = state.history.includes(snap);
  await persistHistory();
  renderHistoryPicker();
  renderBuyerNamesMemory();
  updateDuplicateLastVisibility();
  updateItemsFreshHint();
  notifyHistoryChange();
  closePastInvoiceModal();
  toast(kept ? t('msg_history_added') : t('msg_past_invoice_trimmed'), kept ? 'ok' : 'err');
}

export function setupPastInvoices() {
  $('historyAddPast').addEventListener('click', openPastInvoiceModal);
  $('pastSave').addEventListener('click', savePastInvoice);
  $('pastCancel').addEventListener('click', closePastInvoiceModal);
  $('past_buyer_select').addEventListener('change', applyPastBuyerSelection);
  $('past_taxmode').addEventListener('change', togglePastVatRateVisibility);
  $('pastInvoiceModal').addEventListener('click', (e) => {
    if (e.target === $('pastInvoiceModal')) closePastInvoiceModal();
  });
}
