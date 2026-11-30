import { HELP_TOPICS } from './help-content.js';
import { $, esc } from './helpers.js';
import { CURRENT_LANG } from './i18n.js';
import { renderMarkdown } from './markdown.js';
import { closeModal, openModal } from './modals.js';
import { closeOverflowMenu } from './shell.js';

let helpTopicId = 'start';
let helpSearchTerm = '';

function helpTopics() {
  return HELP_TOPICS[CURRENT_LANG] || HELP_TOPICS.en;
}

function filteredHelpTopics() {
  const topics = helpTopics();
  const term = helpSearchTerm.trim().toLowerCase();
  if (!term) return topics;
  return topics.filter(tp =>
    tp.title.toLowerCase().includes(term) || tp.md.toLowerCase().includes(term));
}

export function renderHelpTopics() {
  const host = document.getElementById('helpTopics');
  const noResults = document.getElementById('helpNoResults');
  if (!host) return;
  const topics = filteredHelpTopics();
  const active = topics.find(tp => tp.id === helpTopicId) || topics[0] || null;
  if (active) helpTopicId = active.id;
  host.innerHTML = topics
    .map(tp => `<button type="button" class="help-topic${tp.id === helpTopicId ? ' active' : ''}" data-topic="${esc(tp.id)}">${esc(tp.title)}</button>`)
    .join('');
  if (noResults) noResults.hidden = topics.length > 0;
  host.querySelectorAll('.help-topic').forEach(btn => {
    btn.addEventListener('click', () => {
      helpTopicId = btn.dataset.topic;
      renderHelpTopics();
    });
  });
  renderHelpContent(active);
}

function renderHelpContent(topic) {
  const title = document.getElementById('helpTopicTitle');
  const body = document.getElementById('helpBody');
  if (!title || !body) return;
  title.textContent = topic ? topic.title : '';
  body.innerHTML = topic ? renderMarkdown(topic.md) : '';
}

export function openHelpModal() {
  const modal = $('helpModal');
  if (!modal) return;
  renderHelpTopics();
  openModal(modal);
}
export function closeHelpModal() {
  const modal = $('helpModal');
  if (!modal) return;
  closeModal(modal);
}

export function setupHelp() {
  document.getElementById('helpSearch').addEventListener('input', (e) => {
    helpSearchTerm = e.target.value;
    renderHelpTopics();
  });
  $('openHelp').addEventListener('click', () => {
    closeOverflowMenu();
    openHelpModal();
  });
  $('helpClose').addEventListener('click', closeHelpModal);
  $('helpModal').addEventListener('click', (e) => {
    if (e.target === $('helpModal')) closeHelpModal();
  });
}
