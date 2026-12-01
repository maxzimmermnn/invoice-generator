---
name: delete-comment
description: Audit the code comments that remain (the ones the lint baseline still allows, or the ones in a path you name), sort each into tautology / stale / excuse / decision record, then delete them: excuses become GitHub issues and decisions move into docs/adr/. The comment baseline then drops. Use when the user runs /delete-comment, asks to purge, triage or audit comments, or wants to lower .comment-baseline.json.
argument-hint: "[path …]  (default: every file with comments)"
---

# /delete-comment

This repo bans code comments ([ADR 1](../../../docs/adr/0001-decisions-live-in-adrs-not-comments.md)). `npm run lint:comments` enforces a per-file ratchet stored in `.comment-baseline.json`. This skill lowers that baseline the same way the first purge did. Run everything from the repo root.

## 1. Inventory

```sh
node scripts/lint-comments.mjs --list [paths…] > "$SCRATCH/comments.json"
node .claude/skills/delete-comment/context.mjs "$SCRATCH/comments.json" [file] [from] [to]
```

`--list` emits every comment block with its exact offsets. A run of line comments on consecutive lines counts as one block. `context.mjs` prints each block by index with the two code lines that follow it (or the code a trailing comment sits on). Read **every** block. Read the surrounding code whenever the next two lines don't settle the verdict. Use a scratch directory for the JSON files, never the repo.

## 2. Verdicts

Write `"$SCRATCH/verdicts.json"` as `{ "<index>": { "kind": …, "target": …, "replaceWith"?: … } }`, with an entry for every index (`purge.mjs` refuses gaps).

| kind | When | Action |
| --- | --- | --- |
| `tautology` | Says what the code already says: a label (`// Build SFNT`), a restated condition, a key-group heading, a JSDoc paraphrase of the signature. | Delete. |
| `stale` | Refers to code or history that no longer holds: moved functions, old file layouts, "← NEU", "was X in the old section", plans the code didn't follow. | Delete. |
| `excuse` | Explains why a workaround is fine: "we approximate", "replicate logic from…", "intentional; if X ever changes, switch to Y", "kept so the pipeline can read it by id", "not evicted, acceptable". The tell is that the code *should* change, and the comment argues it needn't. | Delete **and** file an issue (step 4). `target` = issue slug, shared by comments describing the same hack. |
| `adr` | A non-obvious decision someone could break without knowing: a spec rule (BR-CO-17), a browser quirk, a deliberate trade-off, a format choice, an a11y technique. | Delete after moving its substance into an ADR (step 3). `target` = ADR file. |
| `banner` | A top-level section marker (`// -------- Name --------`, `/* === N. Name === */`) while the file is still too large to navigate without it. | Keep the first line only (`replaceWith` to fix a stale title). These are excuses for file size. Prefer splitting the file, which is tracked as an issue. |
| `keep` | Should be extremely rare: a tool-required directive (`// @ts-expect-error`, a licence header the licence demands). | Leave it. Say why in the PR. |

Calibration from the first purge (755 blocks): about 70 % tautology, 5 % stale, 3 % excuse, 22 % decision. If more than about a third come out as `adr`, you're probably preserving tautologies. Ask whether someone *changing* this code would make a mistake without the sentence. If not, it's a tautology.

When a comment mixes kinds (a banner with a strategy paragraph, a stale lead-in to a real decision), classify it by its most demanding part and carry the rest where it belongs.

## 3. ADRs

`docs/adr/` is organised by topic (see its README). Add each decision to the record whose topic it belongs to, in prose, with the *why* the comment gave. Create `NNNN-title.md` (Status / Date / Context / Decision / Consequences) only for a genuinely new topic, and list it in the README index. Don't paste comments verbatim, and don't create one ADR per comment.

## 4. Issues

Group excuses by underlying hack, one issue per slug. Use `gh issue create --label tech-debt` with:

- **What**: the workaround, with `file:line` (after the purge) and the function names.
- **Why it's a problem**: what breaks or drifts.
- **Fix**: the concrete change.
- **Context**: the deleted comment text, quoted, so nothing is lost.

Show the user the list of issue titles before creating them, because issues are public on the repo.

## 5. Delete and verify

```sh
node .claude/skills/delete-comment/purge.mjs "$SCRATCH/comments.json" "$SCRATCH/verdicts.json"
```

Then verify that removing comments changed no code:

1. Before purging, run `npm run build && npm run build:app` and copy `dist/*.html` to the scratch directory. Do the same after. Extract the `<script type="module">` and `<style>` bodies from both builds. They must be **byte-identical**, because the minifier strips comments. The HTML may differ only in `<!-- -->` comments and whitespace.
2. Files outside the bundle (`scripts/*.mjs`, `src-tauri/**/*.rs`): `node --check` the scripts and read the Rust diff.
3. `git diff` for blank-line artefacts (doubled blank lines, a blank first line).
4. `npm run lint:comments -- --update` lowers the baseline. Commit `.comment-baseline.json` with the purge.

## 6. Report

Tell the user the counts per kind, the lines shed (`git diff --shortstat`), the ADRs touched, the issues filed (with links) and what remains in the baseline and why.
