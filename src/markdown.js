import { esc } from './helpers.js';

export function renderMarkdown(md) {
  const lines = md.split('\n');
  const out = [];
  let inList = false;
  let item = null;
  let para = [];

  const flushPara = () => {
    if (para.length) {
      out.push('<p>' + inlineMD(para.join(' ').trim()) + '</p>');
      para = [];
    }
  };
  const flushItem = () => {
    if (item !== null) { out.push('<li>' + inlineMD(item) + '</li>'); item = null; }
  };
  const closeList = () => {
    flushItem();
    if (inList) { out.push('</ul>'); inList = false; }
  };

  for (let raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flushPara();
      closeList();
      continue;
    }
    if (item !== null && /^\s{2,}\S/.test(line)) {
      item += ' ' + line.trim();
      continue;
    }
    let m;
    if ((m = line.match(/^### (.+)$/))) {
      flushPara(); closeList();
      out.push('<h4>' + esc(m[1]) + '</h4>');
    } else if ((m = line.match(/^## (.+)$/))) {
      flushPara(); closeList();
      out.push('<h3>' + esc(m[1]) + '</h3>');
    } else if ((m = line.match(/^# (.+)$/))) {
      flushPara(); closeList();
      out.push('<h2 class="help-toptitle">' + esc(m[1]) + '</h2>');
    } else if ((m = line.match(/^[-*] (.+)$/))) {
      flushPara();
      flushItem();
      if (!inList) { out.push('<ul>'); inList = true; }
      item = m[1];
    } else {
      closeList();
      para.push(line);
    }
  }
  flushPara();
  closeList();
  return out.join('\n');
}

function isSafeHref(url) {
  const normalized = String(url || '').replace(/[\u0000-\u0020\u007F-\u009F]/g, '').toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith('#')) return true;
  if (normalized.startsWith('/') || normalized.startsWith('./') || normalized.startsWith('../')) return true;
  const schemeMatch = normalized.match(/^([a-z][a-z0-9+\-.]*):/);
  if (!schemeMatch) return true;
  const scheme = schemeMatch[1];
  return scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel';
}

function inlineMD(text) {
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const href = isSafeHref(url) ? url : '#';
    return `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
  });
  return s;
}
