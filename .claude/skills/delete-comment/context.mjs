import { readFileSync } from 'node:fs';

const [listFile, onlyFile, from = 0, to = Infinity] = process.argv.slice(2);
if (!listFile) {
  console.error('usage: node context.mjs <comments.json> [file] [fromIndex] [toIndex]');
  process.exit(2);
}

const comments = JSON.parse(readFileSync(listFile, 'utf8'));
const sources = {};
comments.forEach((c, i) => {
  if ((onlyFile && c.file !== onlyFile) || i < +from || i > +to) return;
  const lines = (sources[c.file] ??= readFileSync(c.file, 'utf8').split('\n'));
  const next = [];
  for (let l = c.endLine; l < lines.length && next.length < 2; l++) if (lines[l].trim()) next.push(lines[l].trim().slice(0, 110));
  const host = c.ownLines ? '' : `  [trailing on: ${lines[c.startLine - 1].trim().slice(0, 90)}]`;
  console.log(`#${i} ${c.file}:${c.startLine}${host}\n${c.text.replace(/^\s+/gm, '  ')}\n    → ${next.join(' ⏎ ')}`);
});
