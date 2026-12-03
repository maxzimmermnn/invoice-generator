import { ElementMotion, reducedMotion } from './motion.js';

const TOAST_MAX_VISIBLE = 4;
const TOAST_DURATION = { ok: 2000, err: 5000, '': 2500 };
const TOAST_ACTION_DURATION = 8000;
const TOAST_FROM = { y: -8, opacity: 0 };
const _toastMotion = new WeakMap();

function flipToasts(host, mutate) {
  const stay = [...host.children].filter(el => !el.dataset.leaving);
  const before = new Map(stay.map(el => [el, el.offsetTop]));
  mutate();
  for (const [el, top] of before) {
    const delta = top - el.offsetTop;
    const m = _toastMotion.get(el);
    if (!delta || !m || el.dataset.leaving || reducedMotion()) continue;
    m.set({ y: m.get('y') + delta });
    m.to({ y: 0 });
  }
}

function dismissToast(el) {
  if (!el.isConnected || el.dataset.leaving) return;
  const host = el.parentElement;
  flipToasts(host, () => {
    const top = el.offsetTop;
    const width = el.offsetWidth;
    el.dataset.leaving = '1';
    Object.assign(el.style, { position: 'absolute', top: top + 'px', right: '0', width: width + 'px' });
  });
  _toastMotion.get(el).to(TOAST_FROM).then(() => el.remove());
}

function renderAction(el, msg, action) {
  const text = document.createElement('span');
  text.className = 'toast-msg';
  text.textContent = msg;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toast-action';
  btn.textContent = action.label;
  btn.addEventListener('click', () => {
    if (el.dataset.leaving) return;
    dismissToast(el);
    action.run();
  });
  el.classList.add('has-action');
  el.append(text, btn);
}

function scheduleDismiss(el, ms) {
  let timer = setTimeout(() => dismissToast(el), ms);
  let held = 0;
  const hold = () => {
    held++;
    clearTimeout(timer);
  };
  const release = () => {
    held = Math.max(0, held - 1);
    if (held === 0) timer = setTimeout(() => dismissToast(el), ms / 2);
  };
  el.addEventListener('pointerenter', hold);
  el.addEventListener('pointerleave', release);
  el.addEventListener('focusin', hold);
  el.addEventListener('focusout', release);
}

export function runLatestToastAction() {
  const host = document.getElementById('toastHost');
  const el = host && [...host.children].find(n => !n.dataset.leaving && n.classList.contains('has-action'));
  if (!el) return false;
  el.querySelector('.toast-action').click();
  return true;
}

export function toast(msg, kind = '', { action } = {}) {
  const host = document.getElementById('toastHost');
  if (!host) return;
  const live = [...host.children].filter(el => !el.dataset.leaving);
  for (let i = TOAST_MAX_VISIBLE - 1; i < live.length; i++) dismissToast(live[i]);
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  if (action) renderAction(el, msg, action);
  else el.textContent = msg;
  const m = new ElementMotion(el, 'fast');
  _toastMotion.set(el, m);
  m.set(TOAST_FROM);
  flipToasts(host, () => host.prepend(el));
  m.to({ y: 0, opacity: 1 });
  if (action) scheduleDismiss(el, TOAST_ACTION_DURATION);
  else setTimeout(() => dismissToast(el), TOAST_DURATION[kind] ?? TOAST_DURATION['']);
}
