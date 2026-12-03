import { updateFilenamePreview } from './filename.js';
import { $, normalizeVatId, nullishToString } from './helpers.js';
import { effectiveInvoiceLang, t } from './i18n.js';
import { refreshInlineValidation } from './inline-validation.js';
import { applyCountryDefaultVat } from './items.js';
import { layer } from './layers.js';
import { openOnboarding } from './onboarding.js';
import { schedulePreviewRender } from './preview.js';
import { closeOverflowMenu } from './shell.js';
import { BOILERPLATE_KEY, state, STORAGE_KEY } from './state.js';
import { store } from './storage.js';
import { collectBoilerplate, loadBoilerplateForLang } from './texts.js';
import { toast } from './toast.js';

const MENU_MARGIN = 8;
const CHIP_MIN_NAME_EM = 5;

function normalizeSeller(s = {}) {
  const text = (v) => nullishToString(v).trim();
  return {
    name: text(s.name),
    name2: text(s.name2),
    line1: text(s.line1),
    zip: text(s.zip),
    city: text(s.city),
    country: nullishToString(s.country, 'DE').trim().toUpperCase(),
    vat: normalizeVatId(s.vat),
    siret: text(s.siret),
    email: text(s.email),
    phone: text(s.phone),
    iban: nullishToString(s.iban).replace(/\s/g, ''),
    bic: text(s.bic),
    bank: text(s.bank),
  };
}

export function setSeller(next, { retuneItems = true } = {}) {
  const previousCountry = state.seller.country;
  state.seller = normalizeSeller(next);
  const ok = store.set(STORAGE_KEY, JSON.stringify(state.seller));
  if (retuneItems && state.seller.country !== previousCountry) applyCountryDefaultVat();
  updateSellerChip();
  updateFilenamePreview();
  schedulePreviewRender();
  return ok;
}

export async function loadSeller() {
  try {
    const v = store.get(STORAGE_KEY);
    if (v) state.seller = normalizeSeller(JSON.parse(v));
  } catch (e) { console.warn('[erechnung] Failed to load seller profile:', e?.message || e); }
  await loadBoilerplateForLang(effectiveInvoiceLang());
  updateSellerChip();
}
async function saveSeller() {
  const ok1 = setSeller(readSellerForm());
  let bMap = {};
  try {
    const raw = store.get(BOILERPLATE_KEY);
    if (raw) bMap = JSON.parse(raw) || {};
  } catch (e) {
    console.warn('[erechnung] Failed to read existing boilerplate map; current language will overwrite:', e?.message || e);
  }
  bMap[effectiveInvoiceLang()] = collectBoilerplate();
  const ok2 = store.set(BOILERPLATE_KEY, JSON.stringify(bMap));
  toast(t(ok1 && ok2 ? 'msg_seller_saved' : 'msg_save_failed'), ok1 && ok2 ? 'ok' : 'err');
}
function readSellerForm() {
  return normalizeSeller(Object.fromEntries(
    Object.keys(state.seller).map(k => [k, $('s_' + k).value])));
}
function fillSellerForm(seller) {
  for (const [k, v] of Object.entries(seller)) $('s_' + k).value = v;
  refreshInlineValidation();
}

export function collectSeller() {
  return { ...state.seller, ...collectBoilerplate() };
}

function placeSellerMenu() {
  const menu = document.getElementById('sellerMenu');
  const chip = document.getElementById('sellerChip');
  const host = menu?.offsetParent;
  if (!menu || !chip || !host) return;
  const c = chip.getBoundingClientRect();
  const h = host.getBoundingClientRect();
  const width = menu.offsetWidth;
  const left = Math.max(MENU_MARGIN, Math.min(c.right - width, window.innerWidth - MENU_MARGIN - width));
  menu.style.right = `${h.right - (left + width)}px`;
  menu.style.transformOrigin = `${c.left + c.width / 2 - left}px 0`;
}

export function openSellerMenu() {
  if (layer('sellerMenu').open) return;
  updateSellerChip();
  document.getElementById('sellerRead').hidden = false;
  document.getElementById('sellerEdit').hidden = true;
  layer('sellerMenu').show();
  placeSellerMenu();
  document.getElementById('sellerChip').setAttribute('aria-expanded', 'true');
  closeOverflowMenu();
}

export function isSellerConfigured() {
  const s = state.seller;
  return Boolean(s.name && (s.line1 || s.city || s.country));
}

function sellerInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '–';
  const first = parts[0][0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] || '');
  return (first + last).toUpperCase();
}

export function fitSellerChip() {
  const chip = document.getElementById('sellerChip');
  const label = document.getElementById('sellerChipLabel');
  if (!chip || !label || !chip.getClientRects().length) return;
  const name = document.getElementById('sellerChipName');
  chip.classList.remove('chip-no-vat', 'chip-avatar-only');
  const clipped = (el) => el.scrollWidth > el.clientWidth + 1;
  const overflowing = () => clipped(label) || clipped(name);
  const truncated = overflowing();
  if (truncated) {
    chip.classList.add('chip-no-vat');
    const minName = parseFloat(getComputedStyle(label).fontSize) * CHIP_MIN_NAME_EM;
    if (overflowing() && label.clientWidth < minName) chip.classList.add('chip-avatar-only');
  }
  const full = chip.getAttribute('aria-label') || '';
  if (truncated) chip.title = full;
  else chip.removeAttribute('title');
}

export function updateSellerChip() {
  const s = state.seller;
  const initials = sellerInitials(s.name);
  const label = s.name
    ? [s.name, s.vat].filter(Boolean).join(' · ')
    : t('seller_chip_empty');
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('sellerAvatar', initials);
  set('sellerAvatarLg', initials);
  set('sellerChipName', s.name || t('seller_chip_empty'));
  set('sellerChipVat', s.name && s.vat ? `· ${s.vat}` : '');
  document.getElementById('sellerChip')?.setAttribute('aria-label', label);
  fitSellerChip();
  set('sellerReadName', s.name || '—');
  const name2El = document.getElementById('sellerReadName2');
  if (name2El) {
    name2El.textContent = s.name2 || '';
    name2El.hidden = !s.name2;
  }
  set('sellerReadVat', s.vat || '—');
  set('sellerReadCountry', s.country || '—');
  set('sellerReadEmail', s.email || '—');
  set('sellerReadPhone', s.phone || '—');
  set('sellerReadIban', s.iban || '—');
  set('sellerReadBic', s.bic || '—');
}

export function isSellerMenuOpen() {
  return layer('sellerMenu').open;
}
export function closeSellerMenu({ restoreFocus = false } = {}) {
  if (!layer('sellerMenu').open) return;
  const menu = document.getElementById('sellerMenu');
  const chip = document.getElementById('sellerChip');
  const hadFocus = menu.contains(document.activeElement);
  if (!document.getElementById('sellerEdit').hidden) cancelSellerEdit();
  layer('sellerMenu').hide();
  chip?.setAttribute('aria-expanded', 'false');
  if ((restoreFocus || hadFocus) && chip) chip.focus();
}

export function startSellerEdit() {
  fillSellerForm(state.seller);
  document.getElementById('sellerRead').hidden = true;
  document.getElementById('sellerEdit').hidden = false;
  $('s_name').focus();
}
function cancelSellerEdit() {
  document.getElementById('sellerEdit').hidden = true;
  document.getElementById('sellerRead').hidden = false;
  updateSellerChip();
}

export function setupSeller() {
  state.seller = normalizeSeller();
  document.getElementById('sellerChip').addEventListener('click', () => {
    if (!layer('sellerMenu').open) openSellerMenu();
    else closeSellerMenu();
  });
  document.getElementById('sellerEditBtn').addEventListener('click', startSellerEdit);
  document.getElementById('sellerCancelBtn').addEventListener('click', cancelSellerEdit);
  document.getElementById('saveSeller').addEventListener('click', async () => {
    await saveSeller();
    document.getElementById('sellerEdit').hidden = true;
    document.getElementById('sellerRead').hidden = false;
    updateSellerChip();
  });
  document.getElementById('sellerRerunBtn').addEventListener('click', () => {
    closeSellerMenu();
    openOnboarding();
  });
  const fit = new ResizeObserver(() => fitSellerChip());
  for (const el of document.querySelectorAll('.app-head, .head-title, #crumbDoc')) fit.observe(el);
  window.addEventListener('resize', () => {
    if (layer('sellerMenu').open) placeSellerMenu();
  });
  new MutationObserver(updateSellerChip).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
