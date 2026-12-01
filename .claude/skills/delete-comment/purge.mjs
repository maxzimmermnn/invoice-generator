import { readFileSync, writeFileSync } from 'node:fs';

const [listFile, verdictFile] = process.argv.slice(2);
if (!listFile || !verdictFile) {
  console.error('usage: node purge.mjs <comments.json from lint-comments --list> <verdicts.json>');
  process.exit(2);
}

const comments = JSON.parse(readFileSync(listFile, 'utf8'));
const verdicts = JSON.parse(readFileSync(verdictFile, 'utf8'));
const KINDS = new Set(['tautology', 'stale', 'excuse', 'adr', 'keep', 'banner']);

const missing = comments.map((_, i) => i).filter((i) => !verdicts[i]);
const unknown = Object.entries(verdicts).filter(([, v]) => !KINDS.has(v.kind));
if (missing.length || unknown.length) {
  if (missing.length) console.error(`no verdict for comment(s): ${missing.join(', ')}`);
  for (const [i, v] of unknown) console.error(`comment ${i}: unknown kind ${JSON.stringify(v.kind)}`);
  process.exit(1);
}

const byFile = Map.groupBy(comments.map((c, i) => ({ ...c, verdict: verdicts[i] })), (c) => c.file);
for (const [file, list] of byFile) {
  let src = readFileSync(file, 'utf8');
  for (const c of [...list].sort((a, b) => b.start - a.start)) {
    if (src.slice(c.start, c.end) !== c.text) {
      console.error(`${file}:${c.startLine} changed since --list ran; re-run --list`);
      process.exit(1);
    }
    const { kind, replaceWith } = c.verdict;
    if (kind === 'keep') continue;
    const lineStart = src.lastIndexOf('\n', c.start - 1) + 1;
    if (kind === 'banner') {
      const firstEnd = src.indexOf('\n', c.start);
      const head = replaceWith ?? src.slice(c.start, firstEnd === -1 ? c.end : Math.min(firstEnd, c.end));
      const lineEnd = src.indexOf('\n', c.end);
      src = src.slice(0, c.start) + head + src.slice(lineEnd === -1 ? src.length : lineEnd);
      continue;
    }
    if (c.ownLines) {
      const lineEnd = src.indexOf('\n', c.end);
      let to = lineEnd === -1 ? src.length : lineEnd + 1;
      const prevBlank = /(^|\n)[ \t]*\n$/.test(src.slice(Math.max(0, lineStart - 200), lineStart));
      const nextEnd = src.indexOf('\n', to);
      if (prevBlank && nextEnd !== -1 && /^[ \t]*$/.test(src.slice(to, nextEnd))) to = nextEnd + 1;
      src = src.slice(0, lineStart) + src.slice(to);
    } else {
      let from = c.start, to = c.end;
      if (/^\s*$/.test(src.slice(lineStart, c.start))) while (src[to] === ' ' || src[to] === '\t') to++;
      else while (from > lineStart && (src[from - 1] === ' ' || src[from - 1] === '\t')) from--;
      src = src.slice(0, from) + src.slice(to);
    }
  }
  writeFileSync(file, src.replace(/^\s*\n/, ''));
}

const tally = {};
for (const v of Object.values(verdicts)) tally[v.kind] = (tally[v.kind] || 0) + 1;
console.log(tally);
