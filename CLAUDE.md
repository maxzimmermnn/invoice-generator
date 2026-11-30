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

This is a **single-file offline browser app**. The build inlines all JS/CSS/fonts into one HTML so the artifact runs straight from the filesystem with no network access. The implications shape the codebase:

- **No dynamic imports / no code splitting** — enforced by `vite-plugin-singlefile` + `assetsInlineLimit: 100000000` + `inlineDynamicImports: true` in `vite.config.js`. Don't introduce lazy chunks or fetched assets.
- **No runtime network calls** (except the desktop app's update check, see below). All fonts (`src/fonts.js`, ~225 KB base64 WOFFs) and libraries (pdf-lib, fontkit, pako) are bundled. Never add a CDN URL or `fetch()` for assets.
- **No framework.** Plain DOM, `$ = document.getElementById`. UI markup lives in `index.html`; logic attaches by id.
- **All state in `localStorage`**, keys namespaced `erechnung:*:v1` (see top of `src/main.js`). The version suffix is the migration boundary — bump it and write a migration if you change a schema.

### Desktop app (`src-tauri/`)

A thin Tauri v2 shell around the same bundle (macOS, Apple Silicon). The Rust side only registers plugins (dialog, fs, updater, process); all logic stays in `main.js`, in the "Desktop app" section, gated on `IS_DESKTOP` (`window.__TAURI__`, injected via `withGlobalTauri` — no `@tauri-apps/*` npm package is bundled). An inline script in `index.html` also sets `html.desktop` before first paint for desktop-only CSS. It does three things:

- `downloadBlob()` is async and routes to a native save panel on desktop (WKWebView ignores `<a download>`). It resolves `false` on cancel — callers must bail before recording the invoice number / history entry.
- Preview divider: `#previewResizer` between form and preview, dragged or moved with the arrow keys (`setupPreviewResizer()`, `erechnung:preview_width:v1`). The preview is limited to 360px–50% of the window and the form to at least 600px; those limits live in CSS and are mirrored in `main.js`. During a drag (and the spring back) `html.preview-resizing` lifts the CSS limits so the divider can rubber-band past them; the width is the pane's inline `flex-basis`. WebKit's PDF viewer doesn't refit when its frame changes width, so width changes re-render the preview — once, after the spring settles, never per frame.
- Self-update: `tauri-plugin-updater` polls `releases/latest/download/latest.json`; the update modal (`#updateModal`) shows the changelog section as notes. This is the **only** network call, desktop-only. The version comes from `package.json` (`"version": "../package.json"` in `tauri.conf.json`).

The app has its own `localStorage` (separate from any browser), so onboarding offers "Import a backup…". The bundle identifier `cool.zimmermann.invoice-generator` scopes that storage — changing it orphans users' data. `dragDropEnabled: false` is required or Tauri swallows HTML5 file drops (PDF embed, backup).

### Module layout

- `index.html` — the static UI shell (redesign "1a"): a 1560px two-column card — left column is the form (header row, seller identity chip, Buyer/Items/Invoice-info tabs, action bar floating over the scrolling panels — `.form-col` is a grid for that), right column is the 500px live-PDF-preview pane — plus the modals (stats, history, help, backup, onboarding, embed, past-invoice, YoY). Every interactive element has an id used by `main.js`. Translatable strings carry `data-i18n="<key>"`. The seller `s_*` inputs inside the seller-chip dropdown are only an edit form for `state.seller` (see ADR 15).
- `src/main.js` (~7,700 lines) — application logic. Organized as banner-comment sections (`// -------- <name> --------`). Major sections, in order: State / Helpers / i18n / Storage / Seller / Buyer / Invoice number / Filename pattern / Text-block presets / History / YoY / Statistics / Items / PDF drop / Country normalization / XML generation / Actions / Font loader / PDF dispatcher / PDF/A output intent / XML embedding / Backup / Help modal / History modal / Embed-XML modal / Redesign shell (fonts, tabs, menus, seller chip, onboarding, due chips, backup modal) / Init / Bootstrap. Use grep for the banner comment to jump to a section.
- `src/layouts.js` — the three invoice PDF renderers (`renderInvoiceModern`, `renderInvoiceDIN5008`, `renderInvoiceTypewriter`) plus shared layout helpers (`shrinkToFit`, `formatPartyAddress`, `drawCenteredBankLine`, `drawJustifiedLines`, `paginateItems`). Exported via the `LAYOUTS` registry — adding a layout means adding an entry there and a renderer function.
- `src/utils.js` — `round2`, `fmt`, `fmtPDF`. Keep dependency-free.
- `src/motion.js` — dependency-free UI springs (no Motion/Framer Motion, by design): `Spring` (damping ratio + response, one shared rAF clock, `.to()` re-targets from the current value and keeps velocity), `ElementMotion` (transform/opacity channels of one element, inline styles cleared at rest), `presence()` (symmetric show/hide; `.open` is the logical state, `hidden` lags until the exit ends), `rubberband()`/`unrubberband()`, `reducedMotion()`, `springConfig('default'|'fast'|'bounce')` read from the `--spring-*` tokens in `styles.css`.
- `src/fonts.js` — base64 WOFF data for the five embedded monospace fonts. Don't read this file casually (huge); use grep with a font key.
- `src/styles.css` — all UI styling, theme tokens for light/dark/auto, plus motion (`--spring-*`, `--press-*`), material (`--material-*`, `--scroll-edge`) and type (`--track-*`, `--leading-*`) tokens. Font sizes are in rem; section 17 holds the `prefers-reduced-motion` / `-reduced-transparency` / `-contrast` blocks.

### PDF pipeline (the non-obvious part)

The PDF/XML pipeline is split across three files and has tight coupling worth knowing before editing:

0. `collectInvoice()` reads the form once into a plain invoice object (seller from `state.seller`, derived due date, totals from `computeTotals()`); every step below takes that object instead of reading inputs by id (ADR 15).
1. `buildXML(invoice)` in `main.js` produces the Factur-X EN 16931 (Comfort, `urn:cen.eu:en16931:2017`) XML. Tax modes (`S`, `AE`, `Z`, `E`, `O`) drive the tax breakdown and exemption codes.
2. `generateInvoicePDF(invoice)` calls `buildInvoiceContext(pdfDoc, invoice)` to assemble a shared `ctx` (seller, buyer, totals, fonts, formatters, `tInvoice` for invoice-language strings, `countryName`), then dispatches to the layout renderer named by `invoice.layout`.
3. `makeDrawKit(pdfDoc, fonts, opts)` is **exported from `main.js` and imported by `layouts.js`** (circular import — intentional). It returns the per-page drawing API (`drawText`, `drawTextRight`, `drawTextCenter`, `drawRule`, `wrapText`, `widthAt`, plus `newPage()`, a `page` getter and constants) that all three renderers rely on. Renderers must call `kit = makeDrawKit(...)` per invoice; `newPage()` swaps the internal page that all draw helpers target — that's how renderers add pages.
4. `embedFacturXIntoPDF(pdfDoc, xml, invoice)` attaches the XML as `factur-x.xml` with `AFRelationship.Alternative`, sets PDF metadata, then calls `addPDFAOutputIntent` (sRGB ICC) and `injectFacturXMP` (PDF/A-3 + Factur-X XMP). `setPDFTrailerID` sets a random `/ID` in the trailer (PDF/A requires one). These steps together are what makes the PDF pass verapdf — don't skip any of them.

### Font loading

pdf-lib expects SFNT/TTF, but the embedded fonts are WOFF. `woffToSfnt()` in `main.js` is a hand-rolled WOFF1→SFNT decoder that uses `pako.inflate` for compressed tables. If a font fails to decode, the loader falls back to pdf-lib's built-in Courier (always available, no network). The `_fontDataCache` keys by font id so repeated PDF generation doesn't re-decode.

The UI font (IBM Plex Mono) reuses the same embedded WOFF data: `injectUIFontFaces()` injects runtime `@font-face` rules from `FONT_DATA['ibm-plex-mono']` — no CDN font, keep it that way. Headings use `'IBM Plex Sans'` with a system-sans fallback (Plex Sans itself is not bundled).

### i18n

Three UI languages (`de`, `en`, `fr`) and three invoice languages (independent of UI). `t(key)` resolves UI strings; `tInvoice(key)` resolves PDF/XML strings using the invoice language. The dictionary is `I18N` near the top of `main.js`. Default boilerplate texts (intro, payment note, greeting, signature, footnote) are **stored per invoice language** (autosaved, debounced, on input — there is no explicit save button) — when adding a new default text, wire it into the per-language storage shape, not a single field. Independently of that, the intro/payment-note/footnote blocks have a named **preset system** (`erechnung:textpresets:v1`, one flat list per block, not per language); legacy `erechnung:footnotes:v1` entries are migrated into the footnote block on first load.

### History, statistics, YoY

History snapshots are capped at `HISTORY_LIMIT = 1000`, newest first, dropped FIFO. The statistics modal groups by currency (no FX conversion — multi-currency invoices stay in separate blocks intentionally). The YoY overlay can be backfilled manually via `yoyData` when history doesn't reach back a full year. The backup JSON export/import covers all `erechnung:*` keys including history and YoY — when adding a new persisted key, extend the backup migration.

## Conventions worth respecting

- New `localStorage` keys: namespace `erechnung:<name>:v1` and add to the backup export/import path in the "Backup" section of `main.js`.
- New translatable strings: add a key to all three languages in `I18N` and reference via `data-i18n` in `index.html` or `t()` / `tInvoice()` in JS. Don't hardcode user-visible English.
- New layout: register in `LAYOUTS` in `layouts.js` and implement a renderer using `makeDrawKit(pdfDoc, fonts, opts)`. Use the shared helpers for address blocks, justified paragraphs, item pagination, and the centered bank footer to keep layouts visually consistent.
- The Help modal is a two-pane topic browser: `HELP_TOPICS` in `main.js` holds eight markdown topics per UI language (`en` / `de` / `fr`) rendered via `renderMarkdown()` (a tiny subset of Markdown, not a full parser). The "Keyboard shortcuts" topic must stay in sync with the global `keydown` bindings (Esc, ⌘/Ctrl+Enter, ⌘/Ctrl+D, 1/2/3, ?).
- Motion (apple-design pass, 2.1.0): animate only `transform` and `opacity` (the preview divider's width is the one deliberate exception — it is the gesture). Use springs from `src/motion.js`, not CSS transitions, for anything the user can interrupt. Default to damping ratio 1 (no bounce); `'bounce'` (0.8) only after a gesture that carried momentum — today only the resizer's release. Every new motion must have a reduced-motion path: `ElementMotion` already turns transforms into jumps and opacity into a short fade; anything hand-rolled must check `reducedMotion()`. Floating layers open from their trigger (`transform-origin`) and close the same way; modals go through `openModal`/`closeModal`, which own the animation (`.open` flips at once, `.closing` + `hidden` follow). Translucent materials only on floating chrome (action bar, menus/popovers), never on modals, and anything with colour on a material gets a solid fill. Don't animate inherited custom properties per frame — set the property on the element itself.
- Don't reach for new runtime dependencies. The whole point is the small, offline, single-file artifact.
- **No code comments.** Non-obvious decisions go into `docs/adr/` (one record per topic — extend the matching one; see its README), workarounds get a GitHub issue instead of a comment justifying them. The only comments left are the top-level section banners, held by the ratchet until `main.js` is split. Before changing code an ADR describes, read the ADR and update it in the same change. `/delete-comment` repeats the audit on what remains.
