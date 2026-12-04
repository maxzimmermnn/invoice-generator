# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install` — install deps (Node ≥20).
- `npm run dev` — Vite dev server with hot reload (serves `index.html`).
- `npm run build` — produce the single distributable. Output is renamed by a post-build hook in `vite.config.js` to `dist/invoice-generator-v<package.json version>.html`. Bump the version in `package.json` before building a release.
- `npm run app:dev` / `npm run app:build` — Tauri desktop shell (needs Rust). `build:app` (`vite build --mode app`) writes an un-renamed `dist-app/index.html` for Tauri.
- `npm run app:release` — signed macOS build; stages `.dmg`, `.app.tar.gz` and `latest.json` in `dist-release/` for attaching to the GitHub release. Signing key: `~/.tauri/invoice-generator.key` (not in the repo).
- `npm run lint:comments` — comment ratchet (`scripts/lint-comments.mjs`, baseline in `.comment-baseline.json`); runs automatically as `prebuild`. After removing comments, `npm run lint:comments -- --update` locks in the lower count.

There are no tests and no CI; the comment ratchet is the only lint.

## Architecture

Two document types share one editor: **invoices** (Factur-X e-invoices, kept as history snapshots) and **estimates** (Kostenvoranschläge, stored and autosaved documents with their own number series, statuses and PDF; never Factur-X). The app starts on a **Home** view (tiles, open invoices, estimate list, embedded history, a stats card); the editor is the second view (ADR 17, 18). Exported invoices carry a hand-marked payment status (open, paid, void; overdue is derived) in their history snapshot (ADR 19).

This is a **single-file offline browser app**. The build inlines all JS/CSS/fonts into one HTML so the artifact runs straight from the filesystem with no network access. The implications shape the codebase:

- **No dynamic imports / no code splitting** — enforced by `vite-plugin-singlefile` + `assetsInlineLimit: 100000000` + `inlineDynamicImports: true` in `vite.config.js`. Don't introduce lazy chunks or fetched assets.
- **No runtime network calls** (except the desktop app's update check, see below). All fonts (`src/fonts.js`, ~225 KB base64 WOFFs) and libraries (pdf-lib, fontkit, pako) are bundled. Never add a CDN URL or `fetch()` for assets.
- **No framework.** Plain DOM, `$ = document.getElementById`. UI markup lives in `index.html`; logic attaches by id.
- **All state in `localStorage`**, keys namespaced `erechnung:*:v1` (see `src/state.js`). The version suffix is the migration boundary — bump it and write a migration if you change a schema.

### Desktop app (`src-tauri/`)

A thin Tauri v2 shell around the same bundle (macOS, Apple Silicon). The Rust side only registers plugins (dialog, fs, updater, process); all logic stays in the web bundle (`src/desktop.js`), gated on `IS_DESKTOP` (`window.__TAURI__`, injected via `withGlobalTauri` — no `@tauri-apps/*` npm package is bundled). An inline script in `index.html` also sets `html.desktop` before first paint for desktop-only CSS. It does three things:

- `downloadBlob()` is async and routes to a native save panel on desktop (WKWebView ignores `<a download>`). It resolves `false` on cancel — callers must bail before recording the invoice number / history entry.
- Preview divider: `#previewResizer` between form and preview, dragged or moved with the arrow keys (`setupPreviewResizer()`, `erechnung:preview_width:v1`). The preview is limited to 360px–50% of the window and the form to at least 600px; those limits live in CSS and are mirrored in `main.js`. During a drag (and the spring back) `html.preview-resizing` lifts the CSS limits so the divider can rubber-band past them; the width is the pane's inline `flex-basis`. WebKit's PDF viewer doesn't refit when its frame changes width, so width changes re-render the preview — once, after the spring settles, never per frame.
- Self-update: `tauri-plugin-updater` polls `releases/latest/download/latest.json`; the update modal (`#updateModal`) shows the changelog section as notes. This is the **only** network call, desktop-only. The version comes from `package.json` (`"version": "../package.json"` in `tauri.conf.json`).

The app has its own `localStorage` (separate from any browser), so onboarding offers "Import a backup…". The bundle identifier `cool.zimmermann.invoice-generator` scopes that storage — changing it orphans users' data. `dragDropEnabled: false` is required or Tauri swallows HTML5 file drops (PDF embed, backup).

### Module layout

- `index.html` — the static UI shell (redesign "1a"): a two-column card (at most 2000px wide in the browser, full window in the desktop app) — left column is the form (one header row: title or breadcrumb on the left; preview toggle, seller identity chip with its dropdown, and the ⋯ menu on the right; then Buyer/Items/Invoice-info tabs, action bar floating over the scrolling panels — `.form-col` is a grid for that), right column is the 500px live-PDF-preview pane — plus the modals (stats, history, help, backup, onboarding, embed, past-invoice, YoY, settings, convert sheet, legacy payment status). `#homeView` takes the tabs/panels/bar rows on Home. `#appCard` carries `data-view` (`home`/`editor`) and `data-doctype` (`invoice`/`estimate`), set only by `views.js`; elements are scoped with `.home-only`, `.editor-only`, `.invoice-only`, `.estimate-only`. Every interactive element has an id used by `main.js`. Translatable strings carry `data-i18n="<key>"`. The seller `s_*` inputs inside the seller-chip dropdown are only an edit form for `state.seller` (see ADR 15).
- `src/main.js` — the entry point: calls every module's `setup…()` (event wiring) in a fixed order, then `init()` (load persisted state, first render, onboarding gate, preview, desktop shell). Modules only *declare* things at evaluation time; all side effects live in their `setup…()` function, so import cycles can't hit a TDZ (ADR 16).
- Application modules in `src/`, one topic each:
  - state & plumbing: `state.js` (storage keys, `state`), `storage.js` (`store`), `helpers.js` (`$`, date/money parsing, `esc`, currency symbols), `strings.js` (`I18N`), `i18n.js` (`t`, `tInvoice`, `tInvoiceIn(lang, …)` for a document's own language, languages);
  - the form: `seller.js`, `buyers.js`, `items.js`, `totals.js` (`computeTotals`), `details.js` (invoice-info tab: due chips, delivery, layout/font/language settings), `texts.js` (default texts + presets), `numbering.js`, `filename.js`, `invoice.js` (`collectInvoice()`, new/duplicate invoice, the in-memory invoice stash `captureInvoiceDraft`/`applyInvoiceDraft`, `requestReplaceInvoice`);
  - estimates: `estimates.js` (data, persistence, status, totals, stats), `estimate-to-invoice.js` (pure KV → `InvoiceDraft` mapping), `estimate-editor.js` (`collectEstimate()`, autosave, open/new, convert flow and item sheet), `settings.js` (settings modal: T&C, estimate number pattern);
  - output: `xml.js` (`buildXML`), `pdf.js` (draw kit, PDF/A, XMP, embedding), `font-loader.js`, `countries.js`, `export.js` (PDF/XML buttons, embed-into-PDF), `checklist.js` (problem list, export pre-flight, Validate popover), `inline-validation.js`, `preview.js` (live preview + divider);
  - history & numbers: `history.js` (snapshots, payment writes `setSnapshotPayment(s)`, `onHistoryChange`), `past-invoices.js`, `stats.js` (pure computations), `stats-view.js` (statistics modal, CSV), `yoy.js` (backfill data + modal);
  - views & home: `views.js` (Home ↔ editor, breadcrumb, `onViewChange`), `home.js` (tiles, estimate list and row menu, embedded history, stats card), `home-stats.js` (pure), `day.js` (`onDayChange`: focus, visibility, midnight);
  - receivables: `receivables.js` (pure, no DOM, importable in Node: payment state, due dates, per-currency sums, aging buckets, legacy decisions, `trimHistory`), `receivables-view.js` (Home card, list, paid popover, row menu, legacy hint and dialog, "open unchanged");
  - chrome: `shell.js` (tabs, overflow menu, theme, global keys), `modals.js`, `layers.js` (floating layers, tooltips), `toast.js` (optional Undo action), `privacy.js` (the amount blur toggle), `onboarding.js`, `backup.js`, `help.js` + `help-content.js` + `markdown.js`, `desktop.js` (Tauri save/update, `downloadBlob`).
- `src/layouts.js` — the `LAYOUTS` registry. Renderers live in `src/layouts/` (`modern.js`, `din5008.js`, `typewriter.js`) with shared helpers in `src/layouts/shared.js` (`shrinkToFit`, `formatPartyAddress`, `drawCenteredBankLine`, `drawJustifiedLines`, `paginateItems`, …) — adding a layout means a renderer file plus a registry entry.
- `src/utils.js` — `round2`, `fmt`, `fmtPDF`. Keep dependency-free.
- `src/motion.js` — dependency-free UI springs (no Motion/Framer Motion, by design): `Spring` (damping ratio + response, one shared rAF clock, `.to()` re-targets from the current value and keeps velocity), `ElementMotion` (transform/opacity channels of one element, inline styles cleared at rest), `presence()` (symmetric show/hide; `.open` is the logical state, `hidden` lags until the exit ends), `rubberband()`/`unrubberband()`, `reducedMotion()`, `springConfig('default'|'fast'|'bounce')` read from the `--spring-*` tokens in `styles.css`.
- `src/fonts.js` — base64 WOFF data for the five embedded monospace fonts. Don't read this file casually (huge); use grep with a font key.
- `src/styles.css` — `@import`s the section files in `src/styles/` (`01-theme-tokens.css` … `22-privacy.css`; 18 Home, 19 views, 20 estimate editor, 21 receivables, 22 privacy; the import order in `styles.css` is the cascade order, not the numbering), inlined at build time. All UI styling, theme tokens for light/dark/auto, plus motion (`--spring-*`, `--press-*`), material (`--material-*`, `--scroll-edge`), type (`--track-*`, `--leading-*`), radius (`--radius-xs|sm|md|lg|full`, by role — ADR 14; no other `border-radius` values) and field-height (`--field-h-*`) tokens. Font sizes are in rem; `17-user-preferences-motion-transparency-contrast.css` holds the `prefers-reduced-motion` / `-reduced-transparency` / `-contrast` blocks.

### PDF pipeline (the non-obvious part)

The PDF/XML pipeline is split across three files and has tight coupling worth knowing before editing:

0. `collectInvoice()` reads the form once into a plain invoice object (seller from `state.seller`, derived due date, totals from `computeTotals()`); every step below takes that object instead of reading inputs by id (ADR 15).
1. `buildXML(invoice)` in `xml.js` produces the Factur-X EN 16931 (Comfort, `urn:cen.eu:en16931:2017`) XML. Tax modes (`S`, `AE`, `Z`, `E`, `O`) drive the tax breakdown and exemption codes.
2. `generateInvoicePDF(invoice)` calls `buildInvoiceContext(pdfDoc, invoice)` to assemble a shared `ctx` (seller, buyer, totals, fonts, formatters, `tInvoice` for invoice-language strings, `countryName`), then dispatches to the layout renderer named by `invoice.layout`.
3. `makeDrawKit(pdfDoc, fonts, opts)` is **exported from `pdf.js` and imported by the renderers in `src/layouts/`** (circular import — intentional). It returns the per-page drawing API (`drawText`, `drawTextRight`, `drawTextCenter`, `drawRule`, `wrapText`, `widthAt`, plus `newPage()`, a `page` getter, constants and `measure(fn)`, a dry run used to derive pagination budgets — ADR 9) that all three renderers rely on. Renderers must call `kit = makeDrawKit(...)` per invoice; `newPage()` swaps the internal page that all draw helpers target — that's how renderers add pages.
4. `embedFacturXIntoPDF(pdfDoc, xml, invoice)` attaches the XML as `factur-x.xml` with `AFRelationship.Alternative`, sets PDF metadata, then calls `addPDFAOutputIntent` (sRGB ICC) and `injectFacturXMP` (PDF/A-3 + Factur-X XMP). `setPDFTrailerID` sets a random `/ID` in the trailer (PDF/A requires one). These steps together are what makes the PDF pass verapdf — don't skip any of them.

**Estimates** run through the same three renderers with `ctx.docType === 'estimate'` (built by `buildEstimateContext()` from `collectEstimate()`): options block in the item flow, deposit line, usage rights, acceptance block, T&C pages (always on a new page, counted in "X / Y"). `generateEstimatePDF()` → `finalizeEstimatePDF()` sets only the Info dictionary and the trailer `/ID` — no XML, no Factur-X XMP, no output intent. An invoice made from an estimate carries `estimateRef`: one "Bezug:" line in the PDF and BT-14 (`SellerOrderReferencedDocument`) in the XML, both only when the reference exists (ADR 9, 17).

### Font loading

pdf-lib expects SFNT/TTF, but the embedded fonts are WOFF. `woffToSfnt()` in `font-loader.js` is a hand-rolled WOFF1→SFNT decoder that uses `pako.inflate` for compressed tables. If a font fails to decode, the loader falls back to pdf-lib's built-in Courier (always available, no network). The `_fontDataCache` keys by font id so repeated PDF generation doesn't re-decode.

The UI font (IBM Plex Mono) reuses the same embedded WOFF data: `injectUIFontFaces()` injects runtime `@font-face` rules from `FONT_DATA['ibm-plex-mono']` — no CDN font, keep it that way. Headings use `'IBM Plex Sans'` with a system-sans fallback (Plex Sans itself is not bundled).

### i18n

Three UI languages (`de`, `en`, `fr`) and three invoice languages (independent of UI). `t(key)` resolves UI strings; `tInvoice(key)` resolves PDF/XML strings using the invoice language. The dictionary is `I18N` in `strings.js`. Default boilerplate texts (intro, payment note, greeting, signature, footnote) are **stored per invoice language** (autosaved, debounced, on input — there is no explicit save button) — when adding a new default text, wire it into the per-language storage shape, not a single field. Independently of that, the intro/payment-note/footnote blocks have a named **preset system** (`erechnung:textpresets:v1`, one flat list per block, not per language); legacy `erechnung:footnotes:v1` entries are migrated into the footnote block on first load. Estimates have their own per-language intro/closing defaults (`erechnung:estimate_texts:v1`) and preset lists (`erechnung:estimate_textpresets:v1`); T&C are kept per invoice language (`erechnung:terms:v1`), and each estimate stores a snapshot of them.

### History, statistics, YoY

History snapshots are capped at `HISTORY_LIMIT = 1000`, newest first. Trimming goes through `trimHistory()` (receivables.js): drafts first, then paid/void, then entries without a payment status, oldest first; an open invoice is never dropped (ADR 19). The statistics modal groups by currency (no FX conversion — multi-currency invoices stay in separate blocks intentionally). The YoY overlay can be backfilled manually via `yoyData` when history doesn't reach back a full year. The backup JSON export/import covers all `erechnung:*` keys including history and YoY — when adding a new persisted key, extend the backup migration.

## Conventions worth respecting

- New `localStorage` keys: namespace `erechnung:<name>:v1` and add to the backup export/import path in `backup.js`.
- New translatable strings: add a key to all three languages in `I18N` and reference via `data-i18n` in `index.html` or `t()` / `tInvoice()` in JS. Don't hardcode user-visible English.
- New layout: add `src/layouts/<name>.js`, register it in `LAYOUTS` in `layouts.js`, and implement the renderer using `makeDrawKit(pdfDoc, fonts, opts)`. Use the shared helpers for address blocks, justified paragraphs, item pagination, and the centered bank footer to keep layouts visually consistent.
- The Help modal is a two-pane topic browser: `HELP_TOPICS` in `help-content.js` holds ten markdown topics per UI language (`en` / `de` / `fr`) rendered via `renderMarkdown()` (a tiny subset of Markdown, not a full parser). The "Keyboard shortcuts" topic must stay in sync with the global `keydown` bindings (Esc, ⌘/Ctrl+Enter, ⌘/Ctrl+D, ⌘/Ctrl+Z for a toast's Undo, 0, e, 1/2/3, ?).
- Receivables: payment state lives only in the snapshot's `payment`; every write is read-modify-write by `snapshotKey()` through `setSnapshotPayment(s)`, keeps unknown keys (room for partial payments), and a correction keeps the payment. Anything that trims or replaces history entries goes through `trimHistory()`. `today` is a parameter of receivables.js, never read inside it.
- Privacy mode: every element that displays an amount carries the class `money` (`moneyHtml()`), so `html.privacy` can blur it (ADR 18).
- Estimates: a new estimate field goes into ADR 17 §2, `sanitizeEstimate()`, `collectEstimate()` and the backup in the same change. Anything that writes into the shared form must first make sure the editor holds the right document (`openInvoiceEditor()` / `openEstimate()`). An invoice without `estimateRef` must keep byte-identical XML and identical PDF draw calls.
- Motion (apple-design pass, 2.1.0): animate only `transform` and `opacity` (the preview divider's width is the one deliberate exception — it is the gesture). Use springs from `src/motion.js`, not CSS transitions, for anything the user can interrupt. Default to damping ratio 1 (no bounce); `'bounce'` (0.8) only after a gesture that carried momentum — today only the resizer's release. Every new motion must have a reduced-motion path: `ElementMotion` already turns transforms into jumps and opacity into a short fade; anything hand-rolled must check `reducedMotion()`. Floating layers open from their trigger (`transform-origin`) and close the same way; modals go through `openModal`/`closeModal`, which own the animation (`.open` flips at once, `.closing` + `hidden` follow). Translucent materials only on floating chrome (action bar, menus/popovers), never on modals, and anything with colour on a material gets a solid fill. Don't animate inherited custom properties per frame — set the property on the element itself.
- UI restraint (ADR 14): accent only for create, selection and overdue (routine actions are `.link-plain`/`.link-muted`); sentence case, no italic, weights 400/600 (500 on tabs); the type scale is 11/12/13/14/16/20/24 px; spacing on a 4px grid; icons come from the SVG sprite in `index.html` (`icon(name)` in scripts), never from text characters.
- Don't reach for new runtime dependencies. The whole point is the small, offline, single-file artifact.
- **No code comments.** Non-obvious decisions go into `docs/adr/` (one record per topic — extend the matching one; see its README), workarounds get a GitHub issue instead of a comment justifying them. The ratchet baseline is empty: no comments anywhere, section banners included — split a file instead of adding one. Before changing code an ADR describes, read the ADR and update it in the same change. `/delete-comment` repeats the audit on what remains.
