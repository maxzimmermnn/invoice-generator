import { normalizeCountry } from './countries.js';
import { $, esc, isValidIBAN } from './helpers.js';
import { t } from './i18n.js';
import { collectInvoice } from './invoice.js';
import { layer } from './layers.js';
import { openSellerMenu, startSellerEdit } from './seller.js';
import { setActiveTab } from './shell.js';
import { toast } from './toast.js';
import { buildXML } from './xml.js';

export function exportPreflight(trigger, invoice) {
  const blocking = collectInvoiceProblems(invoice).filter(p => p.blocking);
  if (blocking.length === 0) {
    closeValidatePopover();
    return true;
  }
  renderValidatePopover(blocking, [], 'validate_footer_blocking', trigger);
  const first = blocking[0];
  if (first.field) revealField(first.field);
  else if (first.tab) setActiveTab(first.tab);
  toast(t('msg_export_blocked', { n: blocking.length }), 'err');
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
    const tab = PROBLEM_FIELD_TAB[id.charAt(0)];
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

export function collectInvoiceProblems(invoice = collectInvoice()) {
  const { mode, seller, buyer, items } = invoice;
  const nums = items.map(it => (Number(it.qty) || 0) * (Number(it.price) || 0));
  const iban = seller.iban;
  return [
    { bad: !invoice.number, key: 'validate_missing_number', field: 'r_number', blocking: true },
    { bad: !invoice.date, key: 'validate_missing_date', field: 'r_date', blocking: true },
    { bad: !seller.name, key: 'validate_missing_seller_name', field: 's_name', blocking: true },
    { bad: !buyer.name, key: 'validate_missing_buyer_name', field: 'b_name', blocking: true },
    countryProblem(seller.country, 's_country', 'validate_missing_seller_country'),
    countryProblem(buyer.country, 'b_country', 'validate_missing_buyer_country'),
    { bad: mode === 'AE' && !seller.vat, key: 'validate_rc_seller_vat', field: 's_vat', blocking: true },
    { bad: mode === 'AE' && !buyer.vat, key: 'validate_rc_buyer_vat', field: 'b_vat', blocking: true },
    { bad: items.length === 0, key: 'validate_missing_items', tab: 'items', blocking: true },
    { bad: mode === 'S' && !seller.vat, key: 'validate_recommend_seller_vat', field: 's_vat' },
    { bad: mode === 'O' && !!(seller.vat || buyer.vat), key: 'validate_o_vat_ids', field: 's_vat' },
    { bad: !nums.every(x => x >= 0), key: 'validate_negative_amounts', tab: 'items' },
    { bad: !!iban && !isValidIBAN(iban), key: 'validate_invalid_iban', field: 's_iban' },
  ].filter(p => p.bad);
}

function renderValidatePopover(problems, passes, footKey, trigger = $('btnValidate')) {
  const pop = document.getElementById('validatePopover');
  if (!pop) return;
  const rows = passes.map(msg => `<div class="v-ok">✓ ${esc(msg)}</div>`);
  for (const p of problems) {
    const cls = p.blocking ? 'v-warn v-blocking' : 'v-warn';
    const label = esc(problemText(p));
    rows.push(p.field || p.tab
      ? `<button type="button" class="${cls} v-jump" data-field="${esc(p.field || '')}"`
        + ` data-tab="${esc(p.tab || '')}">⚠ ${label}</button>`
      : `<div class="${cls}">⚠ ${label}</div>`);
  }
  pop.innerHTML = `<div class="v-title">${esc(t('validate_title'))}</div>`
    + rows.join('')
    + `<div class="v-foot">${esc(t(footKey))}</div>`;
  const v = layer('validatePopover');
  const fresh = !v.open;
  v.show();
  if (fresh) pop.style.transformOrigin = `${trigger.offsetLeft + trigger.offsetWidth / 2 - pop.offsetLeft}px 100%`;
}

export function setupChecklist() {
  document.getElementById('validatePopover').addEventListener('click', (e) => {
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
