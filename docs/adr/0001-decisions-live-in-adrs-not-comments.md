# 1. Decisions live in ADRs, not code comments

- Status: accepted
- Date: 2026-12-01

## Context

By v2.1.0 the codebase carried 755 comment blocks (1,522 comment-only lines, ~11% of the source). An audit sorted them into four kinds:

| Kind | Count | What it was |
| --- | ---: | --- |
| Tautology | 527 | Restated the code underneath (`// Build SFNT`, `// Pre-fill defaults`) or labelled a group of keys. |
| Stale | 34 | Described code that had moved or changed: "FONT_DATA (defined at the bottom of this script)", "search for INVOICE LAYOUT BLOCK", `// ← NEU`, a DecompressionStream plan for an inflater that is now pako. |
| Excuse | 23 | Explained why a workaround was acceptable ("we approximate…", "replicate logic from…", "shallow spread is intentional… if that ever changes, switch to…"). Comments like these make a hack look settled, and the next change copies it. |
| Decision record | 171 | Captured a real, non-obvious decision (EN 16931 rounding, local-midnight dates, the focus-ring trade-off). |

Comments rot because nothing checks them. An excuse comment is worse than none, because it reads as approval.

## Decision

1. Code carries no comments. Names, structure and these records carry the meaning.
2. Non-obvious decisions are recorded here, one ADR per topic, in `docs/adr/NNNN-title.md` (Status / Context / Decision / Consequences). Add to an existing record when a decision belongs to its topic. Write a new one when it doesn't.
3. A workaround gets a GitHub issue, not a comment explaining why it is fine.
4. `npm run lint:comments` (`scripts/lint-comments.mjs`) enforces this as a **ratchet**. `.comment-baseline.json` holds the allowed comment count per file. A file may go down but never up. After removing comments, run `npm run lint:comments -- --update` to lock in the lower count. `--update` refuses to raise a count unless `--force` is passed, and `--force` needs a reason in the PR.
5. The checker parses JS with the oxc parser that Vite already ships (`rolldown/experimental`), so it handles strings, regexes and template literals correctly and adds no dependency. CSS, HTML and Rust use small scanners. Runs of line comments on consecutive lines count as one comment.
6. `/delete-comment` (`.claude/skills/delete-comment/`) repeats the audit on whatever is left.

### What the ratchet still allows

At first the top-level section banners stayed (`// -------- Name --------` in `main.js`/`layouts.js`, `/* === N. Name === */` in `styles.css`), because they were the only way to navigate a 7,700-line `main.js`. They were an excuse for the file's size, not a decision. [#1](https://github.com/maxzimmermnn/invoice-generator/issues/1) split `main.js` into topic modules ([ADR 16](0016-modules-and-startup.md)), `layouts.js` into one file per renderer, and `styles.css` into `@import`ed section files. The banners went with them, and **the baseline is now empty**. When a file needs signposts to be navigable, split it instead.

## Consequences

- Removing the comments shed ~1,500 lines and changed no behaviour. The production bundle's JS and CSS are byte-identical before and after (comments are stripped at build time).
- When you change code that an ADR describes, update the ADR in the same PR. ADRs are reviewed like code, which comments never were.
- No CI exists, so the ratchet runs as `prebuild`: `npm run build` fails if a comment was added.
