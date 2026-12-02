import { ElementMotion, reducedMotion } from './motion.js';

const _modalStack = [];
const MENU_TRIGGERS = { overflowMenu: 'overflowToggle', sellerMenu: 'sellerChip' };
const MENU_SELECTOR = Object.keys(MENU_TRIGGERS).map(id => '#' + id).join(', ');

function _dialogBoxOf(modal) {
  return modal.querySelector('.modal-content') || modal;
}

function _visibleFocusables(root) {
  const sel = 'a[href], button:not([disabled]), input:not([disabled]),'
    + ' select:not([disabled]), textarea:not([disabled]), summary,'
    + ' [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll(sel)).filter(el => {
    if (el.tabIndex < 0) return false;
    if (el.closest('[hidden]') || el.closest('.visually-hidden')) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  });
}

function _applyInertLayers() {
  const top = _modalStack.length ? _modalStack[_modalStack.length - 1].modal : null;
  const shell = document.querySelector('.app-shell');
  if (shell) shell.toggleAttribute('inert', !!top);
  document.querySelectorAll('.modal').forEach(m => {
    m.toggleAttribute('inert', (!!top && m !== top) || m.classList.contains('closing'));
  });
}

const _modalMotion = new WeakMap();
const MODAL_FROM = { scale: 0.96, y: 8 };
let _shellMotion = null;
function modalMotionOf(modal) {
  let mm = _modalMotion.get(modal);
  if (!mm) {
    mm = { scrim: new ElementMotion(modal), box: new ElementMotion(_dialogBoxOf(modal)) };
    _modalMotion.set(modal, mm);
  }
  return mm;
}
function pushBackLayers() {
  const reduced = reducedMotion();
  const depth = _modalStack.length;
  const shell = document.querySelector('.app-shell');
  if (shell) {
    _shellMotion ||= new ElementMotion(shell);
    _shellMotion.to({ scale: depth && !reduced ? 0.985 : 1 });
  }
  _modalStack.forEach((entry, i) => {
    modalMotionOf(entry.modal).box.to({ scale: i < depth - 1 && !reduced ? 0.97 : 1 });
  });
}

export function isModalOpen() {
  return _modalStack.length > 0;
}

export function topModal() {
  return _modalStack.length ? _modalStack[_modalStack.length - 1].modal : null;
}

export function openModal(modal) {
  if (!modal || _modalStack.some(e => e.modal === modal)) return;
  const box = _dialogBoxOf(modal);
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const h = box.querySelector('h2, .help-sidebar-title');
  if (h && !box.hasAttribute('aria-labelledby')) {
    if (!h.id) h.id = (modal.id || 'modal') + 'Title';
    box.setAttribute('aria-labelledby', h.id);
  }
  if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');

  _modalStack.push({ modal, box, opener: document.activeElement });

  const resuming = modal.classList.contains('closing');
  modal.classList.remove('closing');
  modal.classList.add('open');
  modal.removeAttribute('hidden');
  _applyInertLayers();

  const mm = modalMotionOf(modal);
  if (!resuming) {
    mm.scrim.set({ opacity: 0 });
    mm.box.set(MODAL_FROM);
  }
  mm.scrim.to({ opacity: 1 });
  mm.box.to({ y: 0 });
  pushBackLayers();

  box.focus();
}

export function closeModal(modal) {
  if (!modal) return;
  const i = _modalStack.findIndex(e => e.modal === modal);
  const entry = i >= 0 ? _modalStack[i] : null;
  if (i >= 0) _modalStack.splice(i, 1);

  modal.classList.remove('open');
  modal.classList.add('closing');
  _applyInertLayers();
  const mm = modalMotionOf(modal);
  pushBackLayers();
  Promise.all([mm.scrim.to({ opacity: 0 }), mm.box.to(MODAL_FROM)]).then(() => {
    if (!modal.classList.contains('closing')) return;
    modal.classList.remove('closing');
    modal.setAttribute('hidden', '');
    _applyInertLayers();
    mm.scrim.set({ opacity: 1 });
    mm.box.set({ scale: 1, y: 0 });
  });

  let opener = entry && entry.opener;
  const menu = opener && opener.closest && opener.closest('[hidden]')?.closest(MENU_SELECTOR);
  if (menu) opener = document.getElementById(MENU_TRIGGERS[menu.id]);
  if (opener && opener.isConnected && typeof opener.focus === 'function'
      && !opener.closest('[inert]')) {
    opener.focus();
  }
}

export function setupModals() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || _modalStack.length === 0) return;
    const box = _modalStack[_modalStack.length - 1].box;
    const items = _visibleFocusables(box);
    if (items.length === 0) { e.preventDefault(); box.focus(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!box.contains(active)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    }
  }, true);
}
