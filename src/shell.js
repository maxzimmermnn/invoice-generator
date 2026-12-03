import { closeBackupModal } from './backup.js';
import { closeValidatePopover, isValidatePopoverOpen } from './checklist.js';
import { closeUpdateModal } from './desktop.js';
import { closeConvertSheet, newEstimate } from './estimate-editor.js';
import { closeEmbedModal } from './export.js';
import { closeHelpModal, openHelpModal } from './help.js';
import { $ } from './helpers.js';
import { closeHistoryModal } from './history.js';
import { closeEstimateRowMenu, isEstimateRowMenuOpen } from './home.js';
import { t, THEME_KEY } from './i18n.js';
import { requestDuplicateLast, resetNewInvoiceConfirm } from './invoice.js';
import { _removeConfirmBtn, resetRemoveConfirm } from './items.js';
import { _tipOwner, hideTooltip, layer } from './layers.js';
import { closeModal, isModalOpen, topModal } from './modals.js';
import { ElementMotion } from './motion.js';
import { closeOnboarding } from './onboarding.js';
import { closePastInvoiceModal } from './past-invoices.js';
import { closeLegacyModal, closeReceivablesLayers, isReceivablesLayerOpen } from './receivables-view.js';
import { closeSellerMenu, isSellerMenuOpen } from './seller.js';
import { closeSettingsModal } from './settings.js';
import { closeStatsModal, setStatsBuyerDrillDown, statsBuyerDrillDown } from './stats-view.js';
import { store } from './storage.js';
import { runLatestToastAction } from './toast.js';
import { currentDocType, currentView, onViewChange, showHome } from './views.js';
import { closeYoYBackfillModal } from './yoy.js';

const TAB_KEYS = ['buyer', 'items', 'details'];
const MODAL_CLOSERS = {
  embedModal: () => closeEmbedModal(),
  onboardingModal: () => closeOnboarding(),
  updateModal: () => closeUpdateModal(),
  backupModal: () => closeBackupModal(),
  yoyBackfillModal: () => closeYoYBackfillModal(),
  pastInvoiceModal: () => closePastInvoiceModal(),
  helpModal: () => closeHelpModal(),
  statsModal: () => (statsBuyerDrillDown ? setStatsBuyerDrillDown(null) : closeStatsModal()),
  historyModal: () => closeHistoryModal(),
  settingsModal: () => closeSettingsModal(),
  convertSheet: () => closeConvertSheet(),
  recvLegacyModal: () => closeLegacyModal(),
};
const IS_MAC = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');

let _activeTabKey = null;
let _overflowOpenedAt = -Infinity;
let _tabIndicator = null;
const _panelMotion = {};

function tabIndicatorTarget() {
  const btn = document.querySelector('#tabs .tab.active');
  return btn ? { x: btn.offsetLeft, scaleX: btn.offsetWidth } : null;
}
function ensureTabIndicator() {
  if (_tabIndicator) return _tabIndicator;
  const tabs = document.getElementById('tabs');
  const el = document.createElement('span');
  el.className = 'tab-indicator';
  el.setAttribute('aria-hidden', 'true');
  tabs.appendChild(el);
  tabs.classList.add('has-indicator');
  _tabIndicator = new ElementMotion(el, 'fast');
  new ResizeObserver(() => {
    const to = tabIndicatorTarget();
    if (to && !_tabIndicator.running) _tabIndicator.set(to);
  }).observe(tabs);
  document.querySelectorAll('#tabs .tab').forEach(btn => {
    new ResizeObserver(() => {
      const to = tabIndicatorTarget();
      if (to && !_tabIndicator.running) _tabIndicator.set(to);
    }).observe(btn);
  });
  return _tabIndicator;
}

export function setActiveTab(key, focusTab) {
  const prev = _activeTabKey;
  _activeTabKey = key;
  document.querySelectorAll('#tabs .tab').forEach(btn => {
    const active = btn.dataset.tab === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
    if (active && focusTab) btn.focus();
  });
  TAB_KEYS.forEach(k => {
    const panel = document.getElementById('tab-' + k);
    if (panel) panel.hidden = k !== key;
  });

  const indicator = ensureTabIndicator();
  const to = tabIndicatorTarget();
  if (!to) return;
  if (prev === null || prev === key) { if (!indicator.running) indicator.set(to); return; }
  indicator.to(to);
  const panel = document.getElementById('tab-' + key);
  if (!panel) return;
  const m = _panelMotion[key] ||= new ElementMotion(panel, 'fast');
  const dir = TAB_KEYS.indexOf(key) > TAB_KEYS.indexOf(prev) ? 1 : -1;
  m.set({ x: dir * 12, opacity: 0 });
  m.to({ x: 0, opacity: 1 });
}

function isOverflowMenuOpen() {
  return layer('overflowMenu').open;
}
export function openOverflowMenu() {
  const toggle = document.getElementById('overflowToggle');
  if (!layer('overflowMenu').open) layer('overflowMenu').show();
  _overflowOpenedAt = performance.now();
  toggle?.setAttribute('aria-expanded', 'true');
  closeSellerMenu();
}

export function closeOverflowMenu({ restoreFocus = false } = {}) {
  const menu = document.getElementById('overflowMenu');
  const toggle = document.getElementById('overflowToggle');
  const hadFocus = !!menu && menu.contains(document.activeElement);
  resetNewInvoiceConfirm();
  if (layer('overflowMenu').open) layer('overflowMenu').hide();
  toggle?.setAttribute('aria-expanded', 'false');
  if ((restoreFocus || hadFocus) && toggle && toggle.getClientRects().length) toggle.focus();
}

export function applyTheme(pref, { animate = false } = {}) {
  const isDark = pref === 'dark' || (pref === null && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  const flip = () => {
    if (isDark) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
  };
  const changes = isDark !== (root.getAttribute('data-theme') === 'dark');
  if (animate && changes && typeof document.startViewTransition === 'function') {
    document.startViewTransition(flip);
  } else {
    flip();
  }
  const active = pref === 'dark' ? 'dark' : pref === 'light' ? 'light' : 'auto';
  document.querySelectorAll('#themeSegment button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themePref === active);
  });
}

function renderKbdHints() {
  if (IS_MAC) return;
  document.querySelectorAll('kbd[data-kbd]').forEach(k => { k.textContent = `${t('kbd_mod')}+${k.dataset.kbd}`; });
}

export function setupShell() {
  renderKbdHints();
  new MutationObserver(renderKbdHints).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  document.querySelectorAll('#tabs .tab').forEach(btn => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });
  document.getElementById('tabs').addEventListener('keydown', (e) => {
    const current = document.querySelector('#tabs .tab.active');
    if (!current) return;
    const i = TAB_KEYS.indexOf(current.dataset.tab);
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % TAB_KEYS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + TAB_KEYS.length) % TAB_KEYS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TAB_KEYS.length - 1;
    if (next === null) return;
    e.preventDefault();
    setActiveTab(TAB_KEYS[next], true);
  });
  (function setupScrollChrome() {
    const col = document.querySelector('.form-col');
    const panels = document.getElementById('tabPanels');
    const bar = document.querySelector('.action-bar');
    if (!col || !panels || !bar) return;
    const narrow = window.matchMedia('(max-width: 720px)');
    const update = () => {
      let top, below;
      if (narrow.matches) {
        const doc = document.scrollingElement;
        top = false;
        below = doc.scrollHeight - doc.scrollTop - window.innerHeight > 1;
      } else {
        top = panels.scrollTop > 0;
        below = panels.scrollHeight - panels.scrollTop - panels.clientHeight > 1;
      }
      col.classList.toggle('edge-top', top);
      col.classList.toggle('edge-bottom', below);
    };
    const measure = () => {
      panels.style.setProperty('--action-bar-h', bar.offsetHeight + 'px');
      bar.style.setProperty('--scrollbar-w', (panels.offsetWidth - panels.clientWidth) + 'px');
      update();
    };
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    ro.observe(panels);
    panels.querySelectorAll('.tab-panel').forEach(p => ro.observe(p));
    panels.addEventListener('scroll', update, { passive: true });
    window.addEventListener('scroll', update, { passive: true });
    narrow.addEventListener('change', measure);
  })();
  document.getElementById('overflowToggle').addEventListener('click', () => {
    if (layer('overflowMenu').open) closeOverflowMenu();
    else openOverflowMenu();
  });
  document.addEventListener('click', (e) => {
    if (isOverflowMenuOpen() && _overflowOpenedAt < e.timeStamp
        && !e.target.closest('#overflowMenu') && !e.target.closest('#overflowToggle')) {
      closeOverflowMenu();
    }
    if (isSellerMenuOpen() && !e.target.closest('#sellerMenu') && !e.target.closest('#sellerChip')) {
      closeSellerMenu();
    }
    if (isEstimateRowMenuOpen() && !e.target.closest('#estimateRowMenu') && !e.target.closest('.est-menu-btn')) {
      closeEstimateRowMenu();
    }
    if (isValidatePopoverOpen() && !e.target.closest('#validatePopover')
        && !e.target.closest('#btnValidate') && !e.target.closest('#btnPDF') && !e.target.closest('#btnXML')
        && !e.target.closest('#btnEmbed') && !e.target.closest('#btnEstimatePDF')) {
      closeValidatePopover();
    }
  });
  document.addEventListener('keydown', (e) => {
    const tag = ((e.target && e.target.tagName) || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.metaKey || e.ctrlKey;

    if (e.key === 'Escape') {
      if (_tipOwner) { hideTooltip(); return; }
      const top = topModal();
      if (top) {
        const close = MODAL_CLOSERS[top.id];
        if (close) close();
        else closeModal(top);
        return;
      }
      if (isValidatePopoverOpen()) { closeValidatePopover(); return; }
      if (isEstimateRowMenuOpen()) { closeEstimateRowMenu({ restoreFocus: true }); return; }
      if (closeReceivablesLayers({ restoreFocus: true })) return;
      if (isOverflowMenuOpen()) { closeOverflowMenu({ restoreFocus: true }); return; }
      if (isSellerMenuOpen()) { closeSellerMenu({ restoreFocus: true }); return; }
      if (_removeConfirmBtn) resetRemoveConfirm();
      return;
    }
    if (mod && e.key === 'Enter') {
      if (isModalOpen() || currentView() !== 'editor') return;
      e.preventDefault();
      $(currentDocType() === 'estimate' ? 'btnEstimatePDF' : 'btnPDF')?.click();
      return;
    }
    if ((IS_MAC ? e.metaKey : e.ctrlKey) && (e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      if (!isModalOpen()) requestDuplicateLast({});
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z')) {
      if (isTyping || e.target?.isContentEditable || isModalOpen()) return;
      if (runLatestToastAction()) e.preventDefault();
      return;
    }
    if (isTyping || mod || e.altKey || isModalOpen() || isEstimateRowMenuOpen() || isReceivablesLayerOpen()) return;
    if (e.key === '?') {
      e.preventDefault();
      openHelpModal();
      return;
    }
    if (e.key === '0') {
      e.preventDefault();
      if (currentView() !== 'home') showHome({});
      return;
    }
    if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      newEstimate({});
      return;
    }
    if (currentView() === 'editor' && (e.key === '1' || e.key === '2' || e.key === '3')) {
      const map = { 1: 'buyer', 2: 'items', 3: 'details' };
      setActiveTab(map[e.key]);
    }
  });
  document.querySelectorAll('#themeSegment button').forEach(btn => {
    btn.addEventListener('click', () => {
      const pref = btn.dataset.themePref === 'auto' ? null : btn.dataset.themePref;
      if (pref === null) store.del(THEME_KEY);
      else store.set(THEME_KEY, pref);
      applyTheme(pref, { animate: true });
    });
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!store.get(THEME_KEY)) applyTheme(null, { animate: true });
  });
  onViewChange(() => {
    if (isOverflowMenuOpen()) closeOverflowMenu();
    if (isSellerMenuOpen()) closeSellerMenu();
  });
}
