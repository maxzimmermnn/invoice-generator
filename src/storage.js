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
};
