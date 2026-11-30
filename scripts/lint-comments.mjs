import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseSync } from 'rolldown/experimental';

const BASELINE_FILE = '.comment-baseline.json';
const EXCLUDE = new Set(['src/fonts.js']);

function trackedFiles() {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.(m?js|css|html|rs)$/.test(f) && !EXCLUDE.has(f) && existsSync(f));
}

function lineAt(src, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

function jsComments(src, base = 0) {
  const { comments, errors } = parseSync('x.js', src, { lang: 'js', sourceType: 'module' });
  if (errors.length) throw new Error(errors[0].message);
  return comments.map((c) => ({ start: base + c.start, end: base + c.end }));
}

function scanComments(src, { base = 0, line = true, quotes = ['"', "'"] } = {}) {
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quotes.includes(ch)) {
      for (i++; i < src.length && src[i] !== ch; i++) if (src[i] === '\\') i++;
    } else if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out.push({ start: base + i, end: base + stop });
      i = stop - 1;
    } else if (line && ch === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out.push({ start: base + i, end: base + stop });
      i = stop - 1;
    }
  }
  return out;
}

function htmlComments(src) {
  const out = [];
  const re = /<!--[\s\S]*?-->|<script\b[^>]*>([\s\S]*?)<\/script>|<style\b[^>]*>([\s\S]*?)<\/style>/g;
  for (let m; (m = re.exec(src)); ) {
    if (m[0].startsWith('<!--')) out.push({ start: m.index, end: m.index + m[0].length });
    else {
      const body = m[1] ?? m[2];
      const base = m.index + m[0].indexOf(body);
      out.push(...(m[1] !== undefined ? jsComments(body, base) : scanComments(body, { base, line: false })));
    }
  }
  return out;
}

export function extractComments(file, src = readFileSync(file, 'utf8')) {
  let raw;
  if (/\.m?js$/.test(file)) raw = jsComments(src);
  else if (file.endsWith('.css')) raw = scanComments(src, { line: false });
  else if (file.endsWith('.html')) raw = htmlComments(src);
  else if (file.endsWith('.rs')) raw = scanComments(src, { quotes: ['"'] });
  else return [];

  const items = raw
    .sort((a, b) => a.start - b.start)
    .map((c) => ({ ...c, startLine: lineAt(src, c.start), endLine: lineAt(src, c.end - 1) }));

  const merged = [];
  for (const c of items) {
    const prev = merged[merged.length - 1];
    const gap = prev && src.slice(prev.end, c.start);
    if (prev && /^[ \t]*\n[ \t]*$/.test(gap)) {
      prev.end = c.end;
      prev.endLine = c.endLine;
    } else merged.push({ ...c });
  }
  return merged.map((c) => {
    const lineStart = src.lastIndexOf('\n', c.start - 1) + 1;
    const lineEnd = src.indexOf('\n', c.end);
    const before = src.slice(lineStart, c.start);
    const after = src.slice(c.end, lineEnd === -1 ? src.length : lineEnd);
    return {
      file,
      start: c.start,
      end: c.end,
      startLine: c.startLine,
      endLine: c.endLine,
      ownLines: /^\s*$/.test(before) && /^\s*$/.test(after) ? c.endLine - c.startLine + 1 : 0,
      text: src.slice(c.start, c.end),
    };
  });
}

function countAll() {
  const counts = {};
  for (const f of trackedFiles()) {
    const n = extractComments(f).length;
    if (n) counts[f] = n;
  }
  return counts;
}

function main(args) {
  if (args.includes('--list')) {
    const files = args.filter((a) => !a.startsWith('--'));
    const all = (files.length ? files : trackedFiles()).flatMap((f) => extractComments(f));
    process.stdout.write(JSON.stringify(all, null, 2) + '\n');
    return 0;
  }

  const counts = countAll();
  const baseline = existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) : {};
  const files = [...new Set([...Object.keys(counts), ...Object.keys(baseline)])].sort();

  if (args.includes('--update')) {
    const next = {};
    for (const f of files) {
      const now = counts[f] ?? 0;
      const allowed = baseline[f] ?? 0;
      if (now > allowed && !args.includes('--force')) {
        console.error(`refusing to raise ${f} from ${allowed} to ${now} comments (pass --force to override)`);
        return 1;
      }
      if (now) next[f] = now;
    }
    writeFileSync(BASELINE_FILE, JSON.stringify(next, null, 2) + '\n');
    console.log(`${BASELINE_FILE}: ${Object.values(next).reduce((a, b) => a + b, 0)} comments allowed`);
    return 0;
  }

  let failed = false;
  let shrunk = false;
  for (const f of files) {
    const now = counts[f] ?? 0;
    const allowed = baseline[f] ?? 0;
    if (now > allowed) {
      failed = true;
      console.error(`${f}: ${now} comments, baseline allows ${allowed}. Remove the new comment(s); see docs/adr/ for where decisions go.`);
    } else if (now < allowed) shrunk = true;
  }
  if (failed) return 1;
  if (shrunk) console.log('Fewer comments than the baseline allows. Run `npm run lint:comments -- --update` to lock in the progress.');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
