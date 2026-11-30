import { $ } from './helpers.js';
import { t } from './i18n.js';
import { renderMarkdown } from './markdown.js';
import { closeModal, openModal } from './modals.js';
import { setupPreviewResizer } from './preview.js';
import { closeOverflowMenu } from './shell.js';
import { toast } from './toast.js';

export async function downloadBlob(blob, filename) {
  if (IS_DESKTOP) return saveBlobDesktop(blob, filename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 200);
  return true;
}

export const IS_DESKTOP = typeof window !== 'undefined' && !!window.__TAURI__;

async function saveBlobDesktop(blob, filename) {
  try {
    const path = await window.__TAURI__.dialog.save({ defaultPath: filename });
    if (!path) return false;
    await window.__TAURI__.fs.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    return true;
  } catch (e) {
    console.error(e);
    toast(t('msg_file_save_failed') + ' ' + (e && e.message ? e.message : e), 'err');
    return false;
  }
}

let pendingUpdate = null;
let updateInstalling = false;

async function checkForUpdates({ quiet }) {
  if (!quiet) toast(t('msg_update_checking'));
  try {
    const update = await window.__TAURI__.updater.check();
    if (!update) {
      if (!quiet) {
        const version = await window.__TAURI__.app.getVersion();
        toast(t('msg_update_none', { version }), 'ok');
      }
      return;
    }
    openUpdateModal(update);
  } catch (e) {
    console.warn('[erechnung] Update check failed:', e);
    if (!quiet) toast(t('msg_update_check_failed') + ' ' + (e && e.message ? e.message : e), 'err');
  }
}

function openUpdateModal(update) {
  pendingUpdate = update;
  $('updateSummary').textContent = t('update_available', {
    version: update.version, current: update.currentVersion,
  });
  const notes = $('updateNotes');
  const body = (update.body || '').trim();
  notes.innerHTML = body ? renderMarkdown(body) : '';
  notes.hidden = !body;
  $('updateError').hidden = true;
  $('updateInstall').disabled = false;
  $('updateInstall').textContent = t('update_install');
  openModal($('updateModal'));
}
export function closeUpdateModal() {
  if (updateInstalling) return;
  pendingUpdate = null;
  closeModal($('updateModal'));
}

async function installPendingUpdate() {
  if (!pendingUpdate || updateInstalling) return;
  updateInstalling = true;
  const btn = $('updateInstall');
  btn.disabled = true;
  btn.textContent = t('update_installing', { pct: '' });
  let total = 0, received = 0;
  try {
    await pendingUpdate.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength || 0;
      if (event.event === 'Progress') {
        received += event.data.chunkLength;
        if (total) btn.textContent = t('update_installing', { pct: Math.round(received / total * 100) + ' %' });
      }
    });
    await window.__TAURI__.process.relaunch();
  } catch (e) {
    console.error(e);
    updateInstalling = false;
    btn.disabled = false;
    btn.textContent = t('update_install');
    const err = $('updateError');
    err.textContent = t('msg_update_install_failed') + ' ' + (e && e.message ? e.message : e);
    err.hidden = false;
  }
}

export function setupDesktopShell() {
  setupPreviewResizer();
  const item = $('checkUpdates');
  item.hidden = false;
  item.addEventListener('click', () => {
    closeOverflowMenu();
    checkForUpdates({ quiet: false });
  });
  $('updateClose').addEventListener('click', closeUpdateModal);
  $('updateLater').addEventListener('click', closeUpdateModal);
  $('updateInstall').addEventListener('click', installPendingUpdate);
  $('updateModal').addEventListener('click', (e) => {
    if (e.target === $('updateModal')) closeUpdateModal();
  });
  setTimeout(() => checkForUpdates({ quiet: true }), 3000);
}
