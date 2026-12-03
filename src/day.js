import { todayLocalISO } from './helpers.js';

const MIDNIGHT_SLACK_MS = 1000;
const _listeners = new Set();
let _today = null;
let _timer = null;

export function onDayChange(fn) {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

function msToNextMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next - now + MIDNIGHT_SLACK_MS;
}

function arm() {
  clearTimeout(_timer);
  _timer = setTimeout(check, msToNextMidnight());
}

function check() {
  arm();
  const today = todayLocalISO();
  if (today === _today) return;
  _today = today;
  for (const fn of _listeners) {
    try { fn(today); } catch (e) { console.error(e); }
  }
}

export function setupDay() {
  _today = todayLocalISO();
  arm();
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
