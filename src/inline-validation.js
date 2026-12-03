import { ISO_ALPHA3_TO_ALPHA2 } from './countries.js';
import { $, isValidIBAN, parseInvoiceDate } from './helpers.js';
import { t } from './i18n.js';

function validateIBANInline(value) {
  const iban = String(value || '').replace(/\s+/g, '').toUpperCase();
  if (!iban) return null;
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban) || iban.length < 15 || iban.length > 34) {
    return 'err_iban_format';
  }
  return isValidIBAN(iban) ? null : 'err_iban_checksum';
}

function validateVatInline(value, countryCode) {
  const v = String(value || '').replace(/\s+/g, '').toUpperCase();
  if (!v) return null;
  let cc = String(countryCode || '').trim().toUpperCase();
  if (cc.length === 3 && cc in ISO_ALPHA3_TO_ALPHA2) cc = ISO_ALPHA3_TO_ALPHA2[cc];
  if (cc === 'DE') return /^DE\d{9}$/.test(v) ? null : 'err_vat_format_de';
  if (cc === 'FR') return /^FR[A-Z0-9]{2}\d{9}$/.test(v) ? null : 'err_vat_format_fr';
  return /^[A-Z]{2}[A-Z0-9]{2,12}$/.test(v) ? null : 'err_vat_format_generic';
}

function setFieldError(input, msgKey) {
  if (!input) return;
  const id = input.id + 'Error';
  let span = input.parentElement && input.parentElement.querySelector(`.field-error[data-for="${input.id}"]`);
  if (msgKey) {
    input.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
    if (!span) {
      span = document.createElement('span');
      span.className = 'field-error';
      span.dataset.for = input.id;
      span.id = id;
      input.insertAdjacentElement('afterend', span);
    }
    span.textContent = t(msgKey);
    input.setAttribute('aria-describedby', id);
  } else {
    input.classList.remove('invalid');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    if (span) span.remove();
  }
}

function checkDates() {
  const date = $('r_date').value;
  const dStart = $('r_delivery').value;
  const dEnd = $('r_delivery_end').value;
  let dateErr = null;
  if (date) {
    const d = parseInvoiceDate(date);
    const horizon = new Date();
    horizon.setFullYear(horizon.getFullYear() + 1);
    if (d.getTime() > horizon.getTime()) dateErr = 'err_date_future';
  }
  setFieldError($('r_date'), dateErr);
  setFieldError($('r_delivery_end'), (dStart && dEnd && dEnd < dStart) ? 'err_delivery_end_order' : null);
  checkEstimateDates();
}

function checkEstimateDates() {
  const date = $('est_date')?.value;
  const until = $('est_valid_until')?.value;
  setFieldError($('est_valid_until'), (date && until && until < date) ? 'validate_est_valid_order' : null);
}

export function setupInlineValidation() {
  const wire = (inputId, validator) => {
    const el = document.getElementById(inputId);
    if (!el) return;
    const run = () => setFieldError(el, validator());
    el.addEventListener('input', run);
    el.addEventListener('blur', run);
  };
  wire('s_iban', () => validateIBANInline($('s_iban').value));
  wire('s_vat',  () => validateVatInline($('s_vat').value, $('s_country').value));
  wire('b_vat',  () => validateVatInline($('b_vat').value, $('b_country').value));
  $('s_country')?.addEventListener('input', () => setFieldError($('s_vat'), validateVatInline($('s_vat').value, $('s_country').value)));
  $('b_country')?.addEventListener('input', () => setFieldError($('b_vat'), validateVatInline($('b_vat').value, $('b_country').value)));

  const collapseAlpha3 = (el) => {
    const v = el.value.trim().toUpperCase();
    if (v.length === 3 && v in ISO_ALPHA3_TO_ALPHA2) {
      el.value = ISO_ALPHA3_TO_ALPHA2[v];
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  $('s_country')?.addEventListener('blur', (e) => collapseAlpha3(e.target));
  $('b_country')?.addEventListener('blur', (e) => collapseAlpha3(e.target));

  ['r_date', 'r_delivery', 'r_delivery_end'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', checkDates);
    el.addEventListener('blur', checkDates);
  });
  ['est_date', 'est_valid_until'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', checkEstimateDates);
    el.addEventListener('blur', checkEstimateDates);
  });
}

export function refreshInlineValidation() {
  ['s_iban', 's_vat', 'b_vat', 'r_date', 'r_delivery', 'r_delivery_end', 'est_valid_until'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('invalid');
    const old = el.parentElement && el.parentElement.querySelector(`.field-error[data-for="${id}"]`);
    if (old) old.remove();
  });
  ['s_iban', 's_vat', 'b_vat'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === 's_iban') setFieldError(el, validateIBANInline(el.value));
    if (id === 's_vat')  setFieldError(el, validateVatInline(el.value, $('s_country').value));
    if (id === 'b_vat')  setFieldError(el, validateVatInline(el.value, $('b_country').value));
  });
  checkDates();
}
