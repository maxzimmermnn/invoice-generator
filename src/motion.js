const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => REDUCED.matches;

let _tokens = null;
export function springConfig(kind = 'default') {
  if (!_tokens) {
    const cs = getComputedStyle(document.documentElement);
    const n = (name, fb) => parseFloat(cs.getPropertyValue(name)) || fb;
    _tokens = {
      default: { dampingRatio: n('--spring-damping', 1), response: n('--spring-response', 0.35) },
      fast:    { dampingRatio: n('--spring-damping', 1), response: n('--spring-response-fast', 0.25) },
      bounce:  { dampingRatio: n('--spring-bounce-damping', 0.8), response: n('--spring-response', 0.35) },
    };
  }
  return { ..._tokens[kind] };
}

const _active = new Set();
const _dirty = new Set();
let _last = 0;
function _tick(now) {
  const dt = Math.min((now - (_last || now)) / 1000, 1 / 30);
  _last = now;
  for (const s of [..._active]) s._step(dt);
  for (const m of _dirty) m._write();
  _dirty.clear();
  if (_active.size) requestAnimationFrame(_tick); else _last = 0;
}
function _wake(s) {
  if (!_active.size) requestAnimationFrame(_tick);
  _active.add(s);
}

export class Spring {
  constructor(value = 0, { dampingRatio = 1, response = 0.35, precision = 0.001, onUpdate } = {}) {
    Object.assign(this, { value, target: value, velocity: 0, dampingRatio, response, precision, onUpdate });
    this._resolve = null;
  }
  get running() { return _active.has(this); }
  to(target, { velocity, dampingRatio, response } = {}) {
    if (velocity !== undefined) this.velocity = velocity;
    if (dampingRatio !== undefined) this.dampingRatio = dampingRatio;
    if (response !== undefined) this.response = response;
    this.target = target;
    this._settle(false);
    return new Promise((resolve) => {
      this._resolve = resolve;
      _wake(this);
    });
  }
  jump(value) {
    this.stop();
    this.value = this.target = value;
    this.velocity = 0;
    this.onUpdate?.(value);
  }
  stop() { _active.delete(this); this._settle(false); }
  _settle(ok) { const r = this._resolve; this._resolve = null; r?.(ok); }
  _step(dt) {
    const k = (2 * Math.PI / this.response) ** 2;
    const c = 4 * Math.PI * this.dampingRatio / this.response;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += (-k * (this.value - this.target) - c * this.velocity) * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.value - this.target) < this.precision
        && Math.abs(this.velocity) < this.precision * 10) {
      this.value = this.target;
      this.velocity = 0;
      _active.delete(this);
      this.onUpdate?.(this.value);
      this._settle(true);
      return;
    }
    this.onUpdate?.(this.value);
  }
}

const IDENTITY = { x: 0, y: 0, scale: 1, scaleX: 1, opacity: 1 };
export class ElementMotion {
  constructor(el, kind = 'default') {
    this.el = el;
    this.kind = kind;
    this.s = {};
    for (const [key, v] of Object.entries(IDENTITY)) {
      this.s[key] = new Spring(v, { precision: key === 'x' || key === 'y' ? 0.05 : 0.002,
        onUpdate: () => _dirty.add(this) });
    }
  }
  get(key) { return this.s[key].value; }
  get running() { return Object.values(this.s).some(s => s.running); }
  set(values) {
    for (const [k, v] of Object.entries(values)) this.s[k].jump(v);
    this._write();
  }
  to(values, kind = this.kind) {
    const reduced = reducedMotion();
    const cfg = reduced ? { dampingRatio: 1, response: 0.15 } : springConfig(kind);
    return Promise.all(Object.entries(values).map(([k, v]) => {
      if (reduced && k !== 'opacity') { this.s[k].jump(v); return true; }
      return this.s[k].to(v, cfg);
    })).then(all => all.every(Boolean));
  }
  _write() {
    const v = Object.fromEntries(Object.entries(this.s).map(([k, s]) => [k, s.value]));
    const atRest = Object.keys(IDENTITY).every(k => v[k] === IDENTITY[k]) && !this.running;
    this.el.style.transform = atRest ? ''
      : `translate(${v.x}px, ${v.y}px) scale(${v.scale}) scaleX(${v.scaleX})`;
    this.el.style.opacity = atRest ? '' : String(Math.max(0, Math.min(1, v.opacity)));
  }
}

export function presence(el, from, { kind = 'fast', onHidden } = {}) {
  const motion = new ElementMotion(el, kind);
  const p = {
    open: !el.hidden,
    motion,
    show() {
      p.open = true;
      el.style.pointerEvents = '';
      if (el.hidden) { el.hidden = false; motion.set(from); }
      return motion.to(IDENTITY);
    },
    hide() {
      if (!p.open) return Promise.resolve(false);
      p.open = false;
      el.style.pointerEvents = 'none';
      return motion.to(from).then((done) => {
        if (!done || p.open) return false;
        el.hidden = true;
        el.style.pointerEvents = '';
        motion.set(IDENTITY);
        onHidden?.();
        return true;
      });
    },
  };
  return p;
}

export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
export function unrubberband(stretch, dimension, constant = 0.55) {
  const r = Math.min(Math.abs(stretch), dimension * 0.999);
  return Math.sign(stretch) * (r * dimension) / (constant * (dimension - r));
}
