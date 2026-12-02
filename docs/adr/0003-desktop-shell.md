# 3. Tauri desktop shell

- Status: accepted
- Date: 2026-12-01

## Context

The same bundle runs as the browser file and inside a macOS Tauri v2 app (`src-tauri/`). The app exists for what a browser tab can't do: native save dialogs and self-updates.

## Decision

- **Thin shell.** The Rust side only registers plugins (dialog, fs, updater, process). All logic stays in the web bundle, in `src/desktop.js`, gated on `IS_DESKTOP`. The shell injects `window.__TAURI__` (`withGlobalTauri`), so no `@tauri-apps/*` package is bundled, and the browser build never touches it and makes no network calls.
- **Edge-to-edge window.** `html.desktop` is set by an inline script before first paint. On desktop the window is already the frame, so the floating card look (which would leave a dark band around the UI) is dropped and the UI fills the window.
- **Saving files.** WKWebView ignores `<a download>`, so `downloadBlob()` routes to the native save panel. A bare filename lets macOS open the panel in the last-used folder, and the dialog plugin adds the chosen path to the fs scope. `downloadBlob()` resolves `true` once the file is written and `false` on cancel or a failed write (the failure is already shown as a toast). Callers must not record the invoice number or a history entry when it resolves `false`. The browser path cannot observe the download, so it always resolves `true`.
- **Updates.** The updater polls the GitHub Releases feed configured in `tauri.conf.json` (`releases/latest/download/latest.json` → signed `.app.tar.gz`) and verifies the signature against the embedded public key before installing. The quiet check runs 3 s after launch, so the first render goes first, and fails silently (offline, GitHub down). A manual check shows the error.
- **Release staging** (`scripts/release-app.mjs`). It builds the signed app and stages `Invoice-Generator_<v>_aarch64.dmg` (first install), `.app.tar.gz` (updater payload) and `latest.json` (updater feed) in `dist-release/`. These must be attached to the release that GitHub marks "Latest". The script uploads nothing and prints the `gh` command instead. Files are staged under names without spaces because GitHub turns spaces in asset names into dots. The update dialog's notes are this version's CHANGELOG section, with wrapped bullet lines joined into one line each. The dialog runs in the *installed* app, and versions up to 2.1.0 have a Markdown renderer that breaks wrapped list items apart. Every app ever shipped may still read the feed, so the flattening stays even though current versions render wrapped items correctly.
- **Signing key.** `TAURI_SIGNING_PRIVATE_KEY` (a path or the key itself), defaulting to `~/.tauri/invoice-generator.key`. `release-app.mjs` treats the value as a path only if it starts with `/` or `~` or ends in `.key` (Tauri keys are single-line base64, so a newline test mistook key content for a path), expands a leading `~`, and never prints the value. If it is lost, installed apps can no longer verify updates.
- **Separate storage.** The app's `localStorage` starts empty and is scoped by the bundle identifier. Onboarding therefore offers "Import a backup…" for users moving from the browser build. If that import restores nothing usable, the user goes back into setup.

- **Content Security Policy.** `app.security.csp` allows only the bundle itself plus what it really uses: `data:` fonts (the runtime `@font-face`), `blob:` frames (the PDF preview), `data:`/`blob:` images, and Tauri IPC in `connect-src`; `object-src 'none'`. The updater fetches from Rust, so it needs no web origin. Tauri hashes the bundle's inline scripts into `script-src` at build time, so injected script can't run. For `style-src` that hashing is switched off (`dangerousDisableAssetCspModification: ["style-src"]`): once a hash is present, browsers ignore `'unsafe-inline'`, which blocked the injected `@font-face` `<style>` and every `style=""` attribute (checked in a probe build: no fonts loaded, `#statsYearWrap` shown). `devCsp` is the same plus Vite's HMR websocket. Any new runtime resource type (worker, fetch, remote image) must be added here, and checked in the app, not only in the browser build.

## Consequences

- Changing the bundle identifier orphans every user's data.
- The update check is the only network call in either build.
