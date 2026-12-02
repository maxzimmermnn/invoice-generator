# 2. One offline HTML file

- Status: accepted
- Date: 2026-12-01

## Context

The browser build is distributed as a single HTML file that must work from the filesystem with no network: no CDN, no lazy chunks, no fetched assets.

## Decision

- **Everything is inlined.** `vite.config.js` sets `assetsInlineLimit: 100000000`, `cssCodeSplit: false` and `inlineDynamicImports: true`, and uses `vite-plugin-singlefile`.
- **Release filename.** The normal build renames `dist/index.html` to `dist/invoice-generator-v<version>.html` so every release file names its own version. `vite build --mode app` (the Tauri shell's input) skips the rename and writes a plain `dist-app/index.html`.
- **Fonts.** The five monospace invoice fonts are embedded as base64 WOFF (`src/fonts.js`). The UI font, IBM Plex Mono, reuses that same data: `injectUIFontFaces()` registers `@font-face` rules at runtime instead of loading a CDN font. Weight 700 comes from the bold cut, and intermediate weights are synthesised by the browser.
- **Font cache.** `_fontDataCache` holds the decoded SFNT buffers (~50–80 KB each) and never evicts. It is bounded by the five entries in `FONT_OPTIONS`, so the worst case is ~300 KB resident, and it resets on reload. Revisit only if the app ever runs somewhere memory-constrained.
- **Font descriptions are bilingual** (German · English) rather than translated. They are marketing blurbs in a dropdown, and running them through i18n would grow the dictionary for little gain.

## Consequences

- New dependencies cost bundle size directly, so prefer none.
- If a WOFF fails to decode, PDF generation falls back to pdf-lib's built-in Courier, which needs no data, so the **preview** still renders. **Export is blocked** (`validate_font_unavailable`, through `isFontDecodable()`), because a standard-14 font isn't embedded and the result would fail PDF/A. Like the unsupported-character check, the problem sits in the shared problem list, so it also stops an XML-only export; a broken bundled font is a build defect, not a case worth a separate code path.
