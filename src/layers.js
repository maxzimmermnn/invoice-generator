import { t } from './i18n.js';
import { presence } from './motion.js';

const _layers = {};
export function layer(id) {
  const from = {
    overflowMenu:    { scale: 0.96, y: -4, opacity: 0 },
    sellerMenu:      { scale: 0.96, y: -4, opacity: 0 },
    validatePopover: { scale: 0.96, y: 4, opacity: 0 },
    tooltipPopover:  { scale: 0.96, y: -2, opacity: 0 },
    estimateRowMenu: { scale: 0.96, y: -4, opacity: 0 },
    recvRowMenu:     { scale: 0.96, y: -4, opacity: 0 },
    recvPaidPopover: { scale: 0.96, y: -4, opacity: 0 },
  }[id];
  return _layers[id] ||= presence(document.getElementById(id), from);
}

export let _tipOwner = null;
function showTooltip(btn) {
  const pop = document.getElementById('tooltipPopover');
  if (!pop) return;
  const key = btn.getAttribute('data-tip-key');
  pop.textContent = t(key);
  const tip = layer('tooltipPopover');
  const wasOpen = tip.open;
  tip.show();
  const rect = btn.getBoundingClientRect();
  const popW = pop.offsetWidth;
  const popH = pop.offsetHeight;
  let left = rect.left;
  let top = rect.bottom + 6;
  const margin = 8;
  if (left + popW > window.innerWidth - margin) left = window.innerWidth - popW - margin;
  if (left < margin) left = margin;
  const flipped = top + popH > window.innerHeight - margin;
  if (flipped) top = rect.top - popH - 6;
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
  if (!wasOpen) {
    pop.style.transformOrigin = `${rect.left + rect.width / 2 - left}px ${flipped ? '100%' : '0'}`;
    tip.motion.set({ y: flipped ? 2 : -2 });
    tip.show();
  }
  btn.setAttribute('aria-expanded', 'true');
  _tipOwner = btn;
}
export function hideTooltip() {
  if (_tipOwner || layer('tooltipPopover').open) layer('tooltipPopover').hide();
  if (_tipOwner) _tipOwner.setAttribute('aria-expanded', 'false');
  _tipOwner = null;
}

export function setupLayers() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tooltip-btn');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      if (_tipOwner === btn) { hideTooltip(); return; }
      showTooltip(btn);
      return;
    }
    if (_tipOwner && !e.target.closest('#tooltipPopover')) hideTooltip();
  });
}
