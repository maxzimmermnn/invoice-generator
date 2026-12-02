export const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (e) {
      console.warn(`[erechnung] localStorage.setItem(${key}) failed:`, e?.message || e);
      return false;
    }
  },
  del(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  },
  snapshot(prefix) {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) out[key] = localStorage.getItem(key);
      }
    } catch (_) {}
    return out;
  },
  restore(snapshot, prefix) {
    for (const key of Object.keys(this.snapshot(prefix))) {
      if (!(key in snapshot)) this.del(key);
    }
    for (const [key, value] of Object.entries(snapshot)) this.set(key, value);
  },
};
