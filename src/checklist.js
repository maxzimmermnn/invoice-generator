import { normalizeCountry } from './countries.js';
import { collectEstimate } from './estimate-editor.js';
import { DEFAULT_FONT_KEY, fontCharacterSet, FONT_OPTIONS, isFontDecodable } from './font-loader.js';
import { $, esc, icon, isValidIBAN, nullishToString, pdfText } from './helpers.js';
import { findNumberConflict } from './history.js';
import { formatUIDate, t } from './i18n.js';
import { collectInvoice } from './invoice.js';
import { layer } from './layers.js';
import { openSellerMenu, startSellerEdit } from './seller.js';
import { setActiveTab } from './shell.js';
import { state } from './state.js';
import { toast } from './toast.js';
import { currentDocType } from './views.js';
import { buildXML } from './xml.js';

let _correctionConfirmed = null;

export function exportPreflight(trigger, invoice) {
  const problems = collectInvoiceProblems(invoice);
  const blocking = problems.filter(p => p.blocking);
  if (blocking.length === 0) {
    const reexport = problems.find(p => p.key === 'validate_number_reexport');
    const confirmed = _correctionConfirmed === invoice.number;
    _correctionConfirmed = null;
    if (reexport && !confirmed) {
      renderValidatePopover([{ ...reexport, field: '', key: 'validate_number_reexport_confirm' }], [],
        null, trigger, {
          label: t('btn_export_correction'),
          run: () => { _correctionConfirmed = invoice.number; trigger.click(); },
        });
      document.getElementById('validatePopover')?.querySelector('.v-confirm')?.focus();
      return false;
    }
    closeValidatePopover();
    return true;
  }
  _correctionConfirmed = null;
  showBlockingProblems(trigger, blocking);
  return false;
}

export function closeValidatePopover() {
  const pop = document.getElementById('validatePopover');
  if (!pop || !layer('validatePopover').open) return;
  const hadFocus = pop.contains(document.activeElement);
  layer('validatePopover').hide();
  if (hadFocus) document.getElementById('btnValidate')?.focus();
}
export function isValidatePopoverOpen() {
  return layer('validatePopover').open;
}

const PROBLEM_FIELD_TAB = { b: 'buyer', r: 'details' };

function revealField(id) {
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  if (id.startsWith('s_')) {
    openSellerMenu();
    if (document.getElementById('sellerEdit').hidden) startSellerEdit();
  } else {
    const tab = id.startsWith('est_') ? 'details' : PROBLEM_FIELD_TAB[id.charAt(0)];
    if (tab) setActiveTab(tab);
  }
  let d = el.closest('details');
  while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); }
  el.focus();
  if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  return true;
}

function countryProblem(value, field, missingKey) {
  if (!value) return { bad: true, key: missingKey, field, blocking: true };
  try {
    normalizeCountry(value);
    return { bad: false };
  } catch (_) {
    return { bad: true, key: 'err_country_unknown', vars: { input: value }, field, blocking: true };
  }
}

export function problemText(p) {
  return p.text || t(p.key, p.vars);
}

function formatSnapDate(snap) {
  const iso = snap.date || (Number.isFinite(snap.ts) ? new Date(snap.ts).toISOString().slice(0, 10) : '');
  if (!iso) return '—';
  return formatUIDate(iso);
}

function printedTexts(doc) {
  return [
    ...Object.values(doc.seller || {}),
    ...Object.values(doc.buyer || {}),
    doc.number, doc.project, doc.category,
    ...Object.values(doc.texts || {}),
    ...(doc.items || []).map(it => it.desc),
    doc.usageRights,
    doc.docType === 'estimate' && !doc.attachTerms ? '' : doc.terms,
  ];
}

function unsupportedCharsProblem(doc) {
  const font = (FONT_OPTIONS[doc.font] || FONT_OPTIONS[DEFAULT_FONT_KEY]).label;
  if (!isFontDecodable(doc.font)) {
    return { bad: true, key: 'validate_font_unavailable', vars: { font }, tab: 'details', blocking: true };
  }
  const charset = fontCharacterSet(doc.font);
  if (!charset) return { bad: false };
  const missing = new Set();
  for (const text of printedTexts(doc)) {
    for (const ch of pdfText(nullishToString(text))) {
      if (ch !== '\n' && !charset.has(ch.codePointAt(0))) missing.add(ch);
    }
  }
  if (missing.size === 0) return { bad: false };
  const chars = [...missing].slice(0, 20).join(' ') + (missing.size > 20 ? ' …' : '');
  return { bad: true, key: 'validate_unsupported_chars', vars: { font, chars }, tab: 'details', blocking: true };
}

function numberConflictProblem(invoice) {
  const conflict = findNumberConflict(invoice);
  if (!conflict) return { bad: false };
  const vars = {
    number: invoice.number,
    date: formatSnapDate(conflict.snap),
    buyer: conflict.snap.buyerName || conflict.snap.form?.buyer?.name || '—',
  };
  return conflict.sameBuyer
    ? { bad: true, key: 'validate_number_reexport', vars, field: 'r_number' }
    : { bad: true, key: 'validate_number_used', vars, field: 'r_number', blocking: true };
}

export function collectInvoiceProblems(invoice = collectInvoice()) {
  const { mode, seller, buyer, items } = invoice;
  const iban = seller.iban;
  return [
    { bad: !invoice.number, key: 'validate_missing_number', field: 'r_number', blocking: true },
    numberConflictProblem(invoice),
    unsupportedCharsProblem(invoice),
    { bad: !invoice.date, key: 'validate_missing_date', field: 'r_date', blocking: true },
    { bad: !seller.name, key: 'validate_missing_seller_name', field: 's_name', blocking: true },
    { bad: !buyer.name, key: 'validate_missing_buyer_name', field: 'b_name', blocking: true },
    countryProblem(seller.country, 's_country', 'validate_missing_seller_country'),
    countryProblem(buyer.country, 'b_country', 'validate_missing_buyer_country'),
    { bad: mode === 'AE' && !seller.vat, key: 'validate_rc_seller_vat', field: 's_vat', blocking: true },
    { bad: mode === 'AE' && !buyer.vat, key: 'validate_rc_buyer_vat', field: 'b_vat', blocking: true },
    { bad: items.length === 0, key: 'validate_missing_items', tab: 'items', blocking: true },
    { bad: !!(invoice.delivery && invoice.deliveryEnd && invoice.deliveryEnd < invoice.delivery), key: 'validate_period_order', field: 'r_delivery_end', blocking: true },
    { bad: mode === 'S' && items.some(it => (Number(it.vat) || 0) === 0), key: 'validate_s_zero_rate', tab: 'items', blocking: true },
    { bad: mode === 'S' && !seller.vat, key: 'validate_s_seller_vat', field: 's_vat', blocking: true },
    { bad: (mode === 'Z' || mode === 'E') && !seller.vat, key: 'validate_recommend_seller_vat', field: 's_vat' },
    { bad: items.some(it => (Number(it.price) || 0) < 0), key: 'validate_negative_price', tab: 'items', blocking: true },
    { bad: items.some(it => (Number(it.price) || 0) >= 0 && (Number(it.qty) || 0) < 0), key: 'validate_negative_amounts', tab: 'items' },
    { bad: !!iban && !isValidIBAN(iban), key: 'validate_invalid_iban', field: 's_iban' },
  ].filter(p => p.bad);
}

export function collectEstimateProblems(estimate = collectEstimate()) {
  if (!estimate) return [];
  const { mode, seller, buyer } = estimate;
  const iban = seller.iban;
  const items = estimate.items || [];
  return [
    { bad: !estimate.number, key: 'validate_est_missing_number', field: 'est_number', blocking: true },
    { bad: !estimate.date, key: 'validate_missing_date', field: 'est_date', blocking: true },
    { bad: !buyer?.name, key: 'validate_missing_buyer_name', field: 'b_name', blocking: true },
    { bad: !items.some(it => !it.optional), key: 'validate_est_no_items', tab: 'items', blocking: true },
    { bad: !!(estimate.date && estimate.validUntil && estimate.validUntil < estimate.date), key: 'validate_est_valid_order', field: 'est_valid_until', blocking: true },
    unsupportedCharsProblem(estimate),
    { bad: mode === 'AE' && !buyer?.vat, key: 'validate_est_rc_buyer_vat', field: 'b_vat' },
    { bad: !!estimate.attachTerms && !nullishToString(estimate.terms).trim(), key: 'validate_est_terms_empty', field: 'est_terms' },
    { bad: !!iban && !isValidIBAN(iban), key: 'validate_invalid_iban', field: 's_iban' },
  ].filter(p => p.bad);
}

function showBlockingProblems(trigger, blocking) {
  renderValidatePopover(blocking, [], 'validate_footer_blocking', trigger);
  const first = blocking[0];
  if (first.field) revealField(first.field);
  else if (first.tab) setActiveTab(first.tab);
  toast(t('msg_export_blocked', { n: blocking.length }), 'err');
}

export function estimatePreflight(trigger, estimate) {
  const blocking = collectEstimateProblems(estimate).filter(p => p.blocking);
  if (blocking.length === 0) {
    closeValidatePopover();
    return true;
  }
  showBlockingProblems(trigger, blocking);
  return false;
}

function runEstimateValidation() {
  const found = collectEstimateProblems(collectEstimate());
  const ibanProblems = found.filter(p => p.key === 'validate_invalid_iban');
  const fieldProblems = found.filter(p => p.key !== 'validate_invalid_iban');
  const passes = [];
  if (fieldProblems.length === 0) passes.push(t('validate_pass_fields'));
  if (state.seller?.iban && ibanProblems.length === 0) passes.push(t('validate_pass_iban'));
  const problems = [...fieldProblems, ...ibanProblems];
  renderValidatePopover(problems, passes,
    problems.some(p => p.blocking) ? 'validate_footer_blocking' : 'validate_footer');
}

let _popoverAction = null;

function renderValidatePopover(problems, passes, footKey, trigger = $('btnValidate'), action = null) {
  _popoverAction = action;
  const pop = document.getElementById('validatePopover');
  if (!pop) return;
  const rows = passes.map(msg => `<div class="v-ok">${icon('check')}<span>${esc(msg)}</span></div>`);
  for (const p of problems) {
    const cls = p.blocking ? 'v-warn v-blocking' : 'v-warn';
    const label = esc(problemText(p));
    rows.push(p.field || p.tab
      ? `<button type="button" class="${cls} v-jump" data-field="${esc(p.field || '')}"`
        + ` data-tab="${esc(p.tab || '')}">${icon('alert')}<span>${label}</span></button>`
      : `<div class="${cls}">${icon('alert')}<span>${label}</span></div>`);
  }
  pop.innerHTML = `<div class="v-title">${esc(t('validate_title'))}</div>`
    + rows.join('')
    + (action ? `<div class="v-actions"><button type="button" class="btn-accent v-confirm">${esc(action.label)}</button>`
      + `<button type="button" class="link-muted v-cancel">${esc(t('confirm_no'))}</button></div>` : '')
    + (footKey ? `<div class="v-foot">${esc(t(footKey))}</div>` : '');
  const v = layer('validatePopover');
  const fresh = !v.open;
  v.show();
  if (fresh) pop.style.transformOrigin = `${trigger.offsetLeft + trigger.offsetWidth / 2 - pop.offsetLeft}px 100%`;
}

export function setupChecklist() {
  document.getElementById('validatePopover').addEventListener('click', (e) => {
    if (e.target.closest('.v-confirm')) {
      const action = _popoverAction;
      closeValidatePopover();
      action?.run();
      return;
    }
    if (e.target.closest('.v-cancel')) {
      closeValidatePopover();
      return;
    }
    const jump = e.target.closest('.v-jump');
    if (!jump) return;
    closeValidatePopover();
    if (jump.dataset.field) {
      revealField(jump.dataset.field);
    } else if (jump.dataset.tab) {
      setActiveTab(jump.dataset.tab);
      if (jump.dataset.tab === 'items') {
        document.querySelector('#items input[data-k="desc"], #addFirstLine')?.focus();
      }
    }
  });
  $('btnValidate').addEventListener('click', () => {
    const pop = document.getElementById('validatePopover');
    if (!pop) return;
    if (layer('validatePopover').open) { closeValidatePopover(); return; }
    if (currentDocType() === 'estimate') {
      runEstimateValidation();
      pop.focus();
      return;
    }

    const invoice = collectInvoice();
    const found = collectInvoiceProblems(invoice);
    const ibanProblems = found.filter(p => p.key === 'validate_invalid_iban');
    const fieldProblems = found.filter(p => p.key !== 'validate_invalid_iban');
    const blocked = found.some(p => p.blocking);

    const xmlProblems = [];
    const passes = [];
    if (!blocked) {
      try {
        const xml = buildXML(invoice);
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const errNode = doc.getElementsByTagName('parsererror')[0]
          || (doc.documentElement && doc.documentElement.tagName === 'parsererror' ? doc.documentElement : null);
        if (errNode) xmlProblems.push({ key: 'validate_xml_syntax_error', blocking: true });
        else passes.push(t('validate_pass_xml'));
      } catch (e) {
        xmlProblems.push({ text: `${t('msg_error')} ${e.message}`, blocking: true });
      }
    }

    if (fieldProblems.length === 0) passes.push(t('validate_pass_fields'));
    if (invoice.seller.iban && ibanProblems.length === 0) passes.push(t('validate_pass_iban'));

    const problems = [...xmlProblems, ...fieldProblems, ...ibanProblems];
    renderValidatePopover(problems, passes,
      problems.some(p => p.blocking) ? 'validate_footer_blocking' : 'validate_footer');
    pop.focus();
  });
}
