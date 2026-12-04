import { $ } from './helpers.js';
import { store } from './storage.js';

export const PRIVACY_KEY = 'erechnung:privacy:v1';

export function isPrivacyOn() {
  return document.documentElement.classList.contains('privacy');
}

export function setPrivacy(on) {
  document.documentElement.classList.toggle('privacy', on);
  $('privacyToggle').setAttribute('aria-pressed', String(on));
  store.set(PRIVACY_KEY, String(on));
}

export function setupPrivacy() {
  const toggle = $('privacyToggle');
  toggle.setAttribute('aria-pressed', String(isPrivacyOn()));
  toggle.addEventListener('click', () => setPrivacy(!isPrivacyOn()));
}
