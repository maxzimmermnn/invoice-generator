import { IS_DESKTOP } from './desktop.js';
import { $ } from './helpers.js';
import { reducedMotion, rubberband, Spring, springConfig, unrubberband } from './motion.js';
import { isEstimateOpen } from './estimate-editor.js';
import { generateEstimatePreviewPDFBytes, generatePreviewPDFBytes } from './pdf.js';
import { store } from './storage.js';
import { currentDocType, currentView, onViewChange } from './views.js';

const PREVIEW_ENABLED_KEY = 'erechnung:preview_enabled:v1';
export const PREVIEW_WIDTH_KEY = 'erechnung:preview_width:v1';

const PREVIEW_DEBOUNCE_MS = 300;
const PREVIEW_MEDIA_QUERY = window.matchMedia('(min-width: 1024px)');
let previewBlobUrl = null;
let previewRenderTimer = null;
let previewInFlight = false;
let previewPending = false;
let previewHovering = false;
export let previewEnabled = true;
let previewResizing = false;

function isPreviewActive() {
  return previewEnabled && PREVIEW_MEDIA_QUERY.matches && currentView() !== 'home';
}

function previewBytes() {
  const estimate = currentDocType() === 'estimate';
  if (estimate !== isEstimateOpen()) return null;
  return estimate ? generateEstimatePreviewPDFBytes() : generatePreviewPDFBytes();
}

export function schedulePreviewRender() {
  if (!isPreviewActive()) return;
  if (previewHovering) { previewPending = true; return; }
  if (previewRenderTimer) clearTimeout(previewRenderTimer);
  previewRenderTimer = setTimeout(() => {
    previewRenderTimer = null;
    renderPreviewNow();
  }, PREVIEW_DEBOUNCE_MS);
}

async function renderPreviewNow() {
  if (!isPreviewActive()) return;
  if (previewInFlight) { previewPending = true; return; }
  previewInFlight = true;
  previewPending = false;
  const statusEl = document.getElementById('previewStatus');
  const errEl = document.getElementById('previewError');
  if (statusEl) statusEl.hidden = false;
  let failed = false;
  try {
    const pending = previewBytes();
    if (!pending) return;
    const bytes = await pending;
    if (!isPreviewActive()) return;
    const blob = new Blob([bytes], { type: 'application/pdf' });
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    previewBlobUrl = URL.createObjectURL(blob);
    const iframe = document.getElementById('previewFrame');
    const empty = document.getElementById('previewEmpty');
    if (iframe) {
      iframe.src = previewBlobUrl + '#view=Fit';
      iframe.hidden = false;
    }
    if (empty) empty.hidden = true;
  } catch (e) {
    failed = true;
    console.warn('[preview] render failed:', e?.message || e);
  } finally {
    previewInFlight = false;
    if (statusEl) statusEl.hidden = true;
    if (errEl) errEl.hidden = !failed;
    if (previewPending && !previewHovering) schedulePreviewRender();
  }
}

export function setupPreviewListeners() {
  const formScope = document.querySelector('.wrap');
  if (formScope) {
    formScope.addEventListener('input', schedulePreviewRender);
    formScope.addEventListener('change', schedulePreviewRender);
  }
  const pane = document.getElementById('previewPane');
  if (pane) {
    pane.addEventListener('mouseenter', () => { previewHovering = true; });
    pane.addEventListener('mouseleave', () => {
      previewHovering = false;
      if (previewPending) schedulePreviewRender();
    });
  }
  PREVIEW_MEDIA_QUERY.addEventListener('change', () => {
    if (isPreviewActive()) schedulePreviewRender();
  });
  if (pane) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || width === lastWidth) return;
      if (lastWidth && !previewResizing) schedulePreviewRender();
      lastWidth = width;
      if (IS_DESKTOP) syncPreviewResizerAria();
    }).observe(pane);
  }
  const toggle = document.getElementById('previewToggle');
  if (toggle) toggle.addEventListener('click', () => setPreviewEnabled(!previewEnabled));
  onViewChange(() => {
    if (previewRenderTimer) { clearTimeout(previewRenderTimer); previewRenderTimer = null; }
    if (currentView() !== 'home') renderPreviewNow();
  });
}

export async function loadPreviewEnabled() {
  try {
    const v = store.get(PREVIEW_ENABLED_KEY);
    previewEnabled = v === null || v === undefined ? true : v !== 'false';
  } catch (e) {
    console.warn('[erechnung] Failed to load preview-enabled flag:', e?.message || e);
    previewEnabled = true;
  }
  applyPreviewEnabledUI();
}

export async function setPreviewEnabled(v) {
  previewEnabled = !!v;
  try { store.set(PREVIEW_ENABLED_KEY, String(previewEnabled)); } catch (_) {}
  applyPreviewEnabledUI();
  if (previewEnabled) {
    schedulePreviewRender();
  } else {
    if (previewRenderTimer) { clearTimeout(previewRenderTimer); previewRenderTimer = null; }
    const iframe = document.getElementById('previewFrame');
    if (iframe) { iframe.src = 'about:blank'; iframe.hidden = true; }
    const empty = document.getElementById('previewEmpty');
    if (empty) empty.hidden = false;
    const errEl = document.getElementById('previewError');
    if (errEl) errEl.hidden = true;
    if (previewBlobUrl) { URL.revokeObjectURL(previewBlobUrl); previewBlobUrl = null; }
  }
}

const PREVIEW_MIN_WIDTH = 360;
const FORM_MIN_WIDTH = 600;
const PREVIEW_RESIZE_KEY_STEP = 20;

function previewMaxWidth() {
  const cardWidth = $('appCard').clientWidth;
  return Math.max(PREVIEW_MIN_WIDTH, Math.min(cardWidth / 2, cardWidth - FORM_MIN_WIDTH));
}

function syncPreviewResizerAria() {
  const handle = $('previewResizer');
  handle.setAttribute('aria-valuemin', PREVIEW_MIN_WIDTH);
  handle.setAttribute('aria-valuemax', Math.round(previewMaxWidth()));
  handle.setAttribute('aria-valuenow', Math.round($('previewPane').getBoundingClientRect().width));
}

function applyPreviewWidth(px) {
  $('previewPane').style.flexBasis = px + 'px';
}

export function setPreviewWidth(px) {
  const width = Math.round(Math.min(Math.max(px, PREVIEW_MIN_WIDTH), previewMaxWidth()));
  applyPreviewWidth(width);
  syncPreviewResizerAria();
  return width;
}

const PREVIEW_RUBBER_DIMENSION = 120;

export async function setupPreviewResizer() {
  const handle = $('previewResizer');
  const pane = $('previewPane');
  const saved = Number(store.get(PREVIEW_WIDTH_KEY));
  if (saved > 0) applyPreviewWidth(saved);
  syncPreviewResizerAria();

  const spring = new Spring(0, { precision: 0.1, onUpdate: applyPreviewWidth });
  let dragging = false;
  let startX = 0;
  let startRaw = 0;
  let startWidth = 0;
  let history = [];

  const limits = () => [PREVIEW_MIN_WIDTH, previewMaxWidth()];
  const toVisual = (raw) => {
    const [min, max] = limits();
    if (raw < min) return min - rubberband(min - raw, PREVIEW_RUBBER_DIMENSION);
    if (raw > max) return max + rubberband(raw - max, PREVIEW_RUBBER_DIMENSION);
    return raw;
  };
  const toRaw = (visual) => {
    const [min, max] = limits();
    if (visual < min) return min - unrubberband(min - visual, PREVIEW_RUBBER_DIMENSION);
    if (visual > max) return max + unrubberband(visual - max, PREVIEW_RUBBER_DIMENSION);
    return visual;
  };
  const begin = () => {
    previewResizing = true;
    document.documentElement.classList.add('preview-resizing');
  };
  const finish = (width) => {
    previewResizing = false;
    document.documentElement.classList.remove('preview-resizing');
    syncPreviewResizerAria();
    if (Math.round(width) === Math.round(startWidth)) return;
    store.set(PREVIEW_WIDTH_KEY, String(Math.round(width)));
    if (previewRenderTimer) { clearTimeout(previewRenderTimer); previewRenderTimer = null; }
    renderPreviewNow();
  };
  const settleTo = async (target, opts) => {
    if (reducedMotion()) { spring.jump(target); finish(target); return; }
    if (await spring.to(target, opts)) finish(target);
  };

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const current = pane.getBoundingClientRect().width;
    if (!spring.running) startWidth = current;
    spring.stop();
    dragging = true;
    startX = e.clientX;
    startRaw = toRaw(current);
    history = [{ t: e.timeStamp, w: current }];
    begin();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const w = toVisual(startRaw + startX - e.clientX);
    applyPreviewWidth(w);
    history.push({ t: e.timeStamp, w });
    while (history.length > 2 && e.timeStamp - history[0].t > 100) history.shift();
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    const w = pane.getBoundingClientRect().width;
    const first = history[0];
    const dt = (e.timeStamp - first.t) / 1000;
    const velocity = dt > 0 ? (w - first.w) / dt : 0;
    const [min, max] = limits();
    const target = Math.min(Math.max(w, min), max);
    spring.jump(w);
    if (target === w) { finish(w); return; }
    settleTo(target, { velocity, ...springConfig('bounce') });
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
  handle.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' ? 1 : -1;
    const [min, max] = limits();
    const from = spring.running ? spring.target : pane.getBoundingClientRect().width;
    if (!spring.running) { startWidth = from; spring.jump(pane.getBoundingClientRect().width); }
    const target = Math.min(Math.max(from + dir * PREVIEW_RESIZE_KEY_STEP, min), max);
    begin();
    if (Math.abs(target - from) < 0.5) settleTo(target, { velocity: dir * 420, ...springConfig('bounce') });
    else settleTo(target, springConfig('fast'));
  });
}

function applyPreviewEnabledUI() {
  const card = document.getElementById('appCard');
  const btn = document.getElementById('previewToggle');
  if (card) card.classList.toggle('preview-off', !previewEnabled);
  if (btn) btn.setAttribute('aria-pressed', String(previewEnabled));
}
