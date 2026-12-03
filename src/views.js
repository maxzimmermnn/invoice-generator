import { flushEstimateSave } from './estimate-editor.js';
import { $, esc } from './helpers.js';
import { t } from './i18n.js';
import { ElementMotion, reducedMotion } from './motion.js';
import { setActiveTab } from './shell.js';

const HOME_ENTER_FROM = { scale: 1.02, opacity: 0 };
const EDITOR_ENTER_FROM = { scale: 0.96, opacity: 0 };
const AT_REST = { scale: 1, opacity: 1 };
const FADED = { scale: 1, opacity: 0 };
const FROZEN_STYLE = ['position', 'left', 'top', 'width', 'height', 'margin', 'zIndex', 'pointerEvents'];
const FIELD_SELECTOR = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';

let _view = 'home';
let _docType = 'invoice';
let _origin = null;
let _returnTo = null;
let _homeScroll = 0;
const _headMotion = new Map();
const _subscribers = new Set();
const _motion = new WeakMap();

export function currentView() {
  return _view;
}

export function currentDocType() {
  return _docType;
}

function appCard() {
  return $('appCard');
}

function motionOf(el) {
  let m = _motion.get(el);
  if (!m) {
    m = new ElementMotion(el, 'default');
    _motion.set(el, m);
  }
  return m;
}

function homeParts() {
  return [$('homeView')].filter(Boolean);
}

function editorParts() {
  const card = appCard();
  return [$('tabs'), $('tabPanels'), card && card.querySelector('.form-col > .action-bar'), $('previewPane')]
    .filter(Boolean);
}

function isShown(el) {
  return !!el && el.isConnected && el.getClientRects().length > 0;
}

function boxInCard(el) {
  const card = appCard();
  let x = 0;
  let y = 0;
  let node = el;
  while (node && node !== card) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

function originPoint(from) {
  const card = appCard();
  const c = card.getBoundingClientRect();
  if (isShown(from)) {
    const r = from.getBoundingClientRect();
    return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top };
  }
  const top = Math.max(c.top, 0);
  const bottom = Math.min(c.bottom, window.innerHeight);
  return { x: c.width / 2, y: (bottom > top ? (top + bottom) / 2 : c.top + c.height / 2) - c.top };
}

function setOrigin(el, origin, box = boxInCard(el)) {
  el.style.transformOrigin = `${origin.x - box.x}px ${origin.y - box.y}px`;
}

function freeze(el, box) {
  el.classList.add('view-leaving');
  el.setAttribute('inert', '');
  Object.assign(el.style, {
    position: 'absolute',
    left: box.x + 'px',
    top: box.y + 'px',
    width: box.w + 'px',
    height: box.h + 'px',
    margin: '0',
    zIndex: '3',
    pointerEvents: 'none',
  });
}

function unfreeze(el) {
  el.classList.remove('view-leaving');
  el.removeAttribute('inert');
  for (const k of FROZEN_STYLE) el.style[k] = '';
}

function applyAttributes() {
  const card = appCard();
  card.dataset.view = _view;
  card.dataset.doctype = _docType;
}

function fadeHead() {
  const parts = document.querySelectorAll('#appCard .head-title, #appCard .head-actions > :is(.editor-only, .home-only)');
  for (const el of parts) {
    if (!isShown(el)) continue;
    let m = _headMotion.get(el);
    if (!m) { m = new ElementMotion(el, 'fast'); _headMotion.set(el, m); }
    m.set({ opacity: 0 });
    m.to({ opacity: 1 });
  }
}

function switchViews(toView, origin) {
  const toHome = toView === 'home';
  const entering = toHome ? homeParts() : editorParts();
  const leaving = toHome ? editorParts() : homeParts();
  const reduced = reducedMotion();
  const leavingTo = reduced ? FADED : toHome ? EDITOR_ENTER_FROM : HOME_ENTER_FROM;
  const enterFrom = reduced ? FADED : toHome ? HOME_ENTER_FROM : EDITOR_ENTER_FROM;

  const toFreeze = leaving
    .filter(el => !el.classList.contains('view-leaving') && isShown(el))
    .map(el => [el, boxInCard(el)]);
  for (const [el, box] of toFreeze) freeze(el, box);
  const resuming = new Set(entering.filter(el => el.classList.contains('view-leaving')));
  for (const el of resuming) unfreeze(el);

  applyAttributes();
  notify();

  for (const el of entering) {
    if (!isShown(el)) continue;
    const m = motionOf(el);
    setOrigin(el, origin);
    if (!resuming.has(el)) m.set(enterFrom);
    m.to(AT_REST).then(done => {
      if (done && !el.classList.contains('view-leaving')) el.style.transformOrigin = '';
    });
  }
  for (const el of leaving) {
    if (!el.classList.contains('view-leaving')) continue;
    const m = motionOf(el);
    setOrigin(el, origin, { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0 });
    m.to(leavingTo, 'fast').then(done => {
      if (!done || !el.classList.contains('view-leaving')) return;
      unfreeze(el);
      m.set(AT_REST);
      el.style.transformOrigin = '';
    });
  }
  fadeHead();
}

function fadeEditorContent() {
  for (const el of editorParts()) {
    if (!isShown(el)) continue;
    const m = motionOf(el);
    el.style.transformOrigin = '';
    m.set({ opacity: 0 });
    m.to({ opacity: 1 }, 'fast');
  }
}

function notify() {
  for (const fn of _subscribers) {
    try { fn(_view, _docType); } catch (e) { console.error(e); }
  }
}

function syncSkipLink() {
  const link = $('skipLink');
  if (!link) return;
  const key = _view === 'home' ? 'skip_to_content' : (_docType === 'estimate' ? 'skip_to_estimate_form' : 'skip_to_form');
  link.setAttribute('href', _view === 'home' ? '#homeView' : '#tabPanels');
  link.setAttribute('data-i18n', key);
  link.textContent = t(key);
}

function narrowLayout() {
  return window.matchMedia('(max-width: 720px)').matches;
}

function focusHomeTarget() {
  const home = $('homeView');
  let el = _returnTo && _returnTo.el;
  if (!isShown(el) && _returnTo && _returnTo.key && home) {
    el = home.querySelector(`[data-return-key="${CSS.escape(_returnTo.key)}"]`);
  }
  if (!isShown(el)) el = $('appTitle');
  el?.focus();
}

function focusEditorTarget(fresh) {
  if (fresh) {
    const panel = document.querySelector('#tabPanels .tab-panel:not([hidden])');
    const field = panel && [...panel.querySelectorAll(FIELD_SELECTOR)].find(isShown);
    if (field) { field.focus({ preventScroll: true }); return; }
  }
  const tab = document.querySelector('#tabs .tab.active') || document.querySelector('#tabs .tab');
  tab?.focus({ preventScroll: true });
}

export async function showHome({ from } = {}) {
  if (_view === 'editor') {
    try { await flushEstimateSave(); } catch (e) { console.error(e); }
  }
  if (_view === 'home') {
    applyAttributes();
    syncSkipLink();
    notify();
    return;
  }
  _view = 'home';
  const origin = _origin || originPoint(from);
  switchViews('home', origin);
  const home = $('homeView');
  if (home) home.scrollTop = _homeScroll;
  if (narrowLayout()) window.scrollTo(0, 0);
  syncSkipLink();
  focusHomeTarget();
}

export async function showEditor(docType, { from, tab, fresh = false } = {}) {
  const nextDoc = docType === 'estimate' ? 'estimate' : 'invoice';
  const fromHome = _view === 'home';
  const docChanged = nextDoc !== _docType;
  _docType = nextDoc;
  if (tab) setActiveTab(tab);
  if (fromHome) {
    const home = $('homeView');
    _homeScroll = home ? home.scrollTop : 0;
    _origin = originPoint(from);
    _returnTo = isShown(from) && $('homeView')?.contains(from)
      ? { el: from, key: from.dataset.returnKey || '' }
      : null;
    _view = 'editor';
    switchViews('editor', _origin);
    if (narrowLayout()) window.scrollTo(0, 0);
  } else {
    applyAttributes();
    if (docChanged) fadeEditorContent();
    notify();
  }
  updateBreadcrumb();
  syncSkipLink();
  if (fromHome || docChanged) focusEditorTarget(fresh);
}

export function onViewChange(fn) {
  _subscribers.add(fn);
  return () => _subscribers.delete(fn);
}

export function updateBreadcrumb() {
  const doc = $('crumbDoc');
  if (!doc) return;
  const isEstimate = _docType === 'estimate';
  const field = $(isEstimate ? 'est_number' : 'r_number');
  const number = (field && field.value || '').trim();
  const label = t(isEstimate ? 'crumb_estimate' : 'crumb_invoice');
  doc.innerHTML = `<span class="crumb-type">${esc(label)}</span> `
    + `<span class="crumb-num${number ? '' : ' crumb-untitled'}">${esc(number || t('crumb_untitled'))}</span>`;
}

export function setupViews() {
  applyAttributes();
  $('crumbHome')?.addEventListener('click', (e) => showHome({ from: e.currentTarget }));
  document.addEventListener('input', (e) => {
    const id = e.target && e.target.id;
    if (id === 'r_number' || id === 'est_number') updateBreadcrumb();
  });
  new MutationObserver(() => {
    updateBreadcrumb();
    syncSkipLink();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
