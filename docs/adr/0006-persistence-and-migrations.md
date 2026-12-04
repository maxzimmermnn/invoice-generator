# 6. Persistence, backups and migrations

- Status: accepted
- Date: 2026-12-01

## Decision

### Keys and migrations

- Keys follow `erechnung:<name>:v1`, and the version suffix is the migration boundary. `migrateLocalStorageKey(old, new, transform?)` handles renames and schema bumps. It is idempotent (a no-op once the new key exists) and **synchronous**, because some of the keys it migrates (lang, invoice_lang, theme) are read synchronously at init.
- `store` is a **synchronous** wrapper around `localStorage` that swallows access errors (private mode, blocked storage). Being synchronous, it can answer before first paint, so theme and language go through it like every other key. Only `migrateLocalStorageKey()`, `store.snapshot()`/`store.restore()` and the pre-paint script in `index.html` (theme, privacy mode) touch `localStorage` directly. A missing theme key means "auto", which keeps older backups valid.
- `store.set` failures are logged rather than thrown. The usual cause is `QuotaExceededError` as history, YoY data and buyers approach the ~5 MB limit.

### Seller data

- The seller's master data ("Stammdaten") lives in one key. The five default texts (intro, payment note, greeting, signature, footnote) live in a **per-invoice-language** map and autosave as the user types (debounced). The debounce captures the invoice language **when it is scheduled**, and any pending save is flushed before `loadBoilerplateForLang()` replaces the fields, before `applyHistorySnapshot()` overwrites them, and on `pagehide`. Text typed just before switching the invoice language used to be lost or filed under the new language. The filename-pattern debounce is flushed on `pagehide` too.
- History snapshots store the seller in the old merged shape (master data + the five texts, `collectSeller()` / `buildHistorySnapshot()`), so older app versions can still read history from new backups. Backup export itself writes the stored keys as they are. On import, a legacy backup whose seller object carries the texts is migrated into the effective invoice language.

### Invoice settings

Invoice font, layout and invoice language each have exactly one copy (`state.font`, `state.layout`, `INVOICE_LANG`) and one setter (`setInvoiceFont`, `setInvoiceLayout`, `setInvoiceLang`). The setter validates, persists and syncs every control that shows the value: the font select, the layout segmented control and summary, the filename preview, the language select. PDF and XML generation read the state, never a `<select>`. A history clone calls `setInvoiceLang(lang, { reloadBoilerplate: false })`, because reloading the per-language texts would overwrite the snapshot's. It does so only when the snapshot has a language: hand-entered past invoices store `''`, and passing that on would delete the stored invoice language. At startup `loadInvoiceSettings()` reads the stored values without writing defaults back, so a backup only carries settings the user actually chose.

### Text-block presets

- Intro, payment note and footnote each have a named preset list plus a selected id. The textarea holds the live value. When it differs from the selected preset's text the block is "dirty" and offers "Save as new preset…".
- On first run, an empty block adopts its selected preset's text, so the form doesn't start with three dirty blocks. Existing text is never overwritten.
- Legacy `erechnung:footnotes:v1` presets are folded into the footnote block on first load. The old key is **left in place and still exported**, so older app versions can restore from new backups.
- Shipped "small business" preset labels that implied the wrong regime (the French "Franchise en base" cites §19 UStG, which is German law) are relabelled once, in the language they were seeded in. The match is on the exact shipped string, so a preset the user renamed is left alone.
- Legacy German filename-pattern tokens (`{verkäufer}`, `{projekt}`, `{kunde}`, `{kategorie}`, `{datum}`) are rewritten to English at the **only two entry points**, `loadFilenamePattern` and `importData`, so the resolver knows only the English tokens. Any new entry point must migrate too.

### Backups

- Import is **staged**. Choosing a file only parses and sanitises it and shows a summary. Nothing is applied until "Restore backup" is clicked.
- `sanitizeBackupPayload()` checks shapes, drops malformed sections and filters arrays to well-formed entries, so bad data can't crash later code. It does not judge semantic correctness. Enum and null checks for font/layout/lang/theme happen at restore time. History entries go through `sanitizeHistoryEntry()` (history.js), which `loadHistory()` also applies to stored history: `number`, `date`, `currency` and `buyerName` become strings, `ts` and `total` must be finite numbers (or numeric strings) or the entry is dropped, a non-numeric `net`/`tax` is removed so statistics recompute it, `form.items` is filtered to objects and `form.buyer` defaults to `{}`. A `buyerName` of `12345` used to make every start-up throw. Boilerplate bodies keep only their string fields.
- **A failed restore leaves the store untouched.** Everything is validated before the first write. As a backstop, `applyBackupPayload()` snapshots every `erechnung:*` key first (`store.snapshot()`), restores that snapshot if anything throws, and reloads the app so the in-memory state matches the store again.
- **Restoring never lowers the invoice counter.** The counter becomes the highest of the current counter, the backup's `last_invoice` and the highest `{counter}` found in the restored history (parsed with the restored pattern via `patternToCounterRegex()`). Restoring an older backup would otherwise hand out numbers that were already used. After the restore, the number field is cleared and refilled with the next number. The staged summary shows the backup's seller name, VAT ID, IBAN, BIC and last invoice number, and highlights each one that would change the current value ("IBAN changes: FR76… → DE89…"). A backup whose last number is older than the current one says the counter stays where it is.
- Sections added in later backup format versions are optional. An older backup leaves the current values for those sections untouched. The preview width is carried even by the browser build (which has no divider), so a later export doesn't lose it.
- `privacy_mode` (ADR 18) is an optional boolean added within format 9; a backup without it leaves the current setting.
- **Format 9** adds the estimate sections of [ADR 17](0017-estimates.md) §5: `estimates`, `estimate_counter`, `estimate_number_pattern`, `estimate_valid_days`, `estimate_texts`, `estimate_text_presets` (the stored `{ presets, selected }` object), `estimate_filename`, `terms`, `terms_on_invoices`. Export writes the stored keys as they are, after flushing the open estimate's autosave and the estimate default texts, and writes `null` for a key that was never set. Each section is checked on its own (estimates through `sanitizeEstimates()`, presets through `sanitizeEstimateTextPresets()`, text maps keep only their string values). A backup without any estimate section, such as every format-8 backup, touches none of these keys, not even the estimate counter. The estimate counter follows the invoice rule: the highest of the current counter, the backup's `estimate_counter` and the highest `{counter}` among the restored estimates (parsed with the restored estimate pattern). After the restore, `reloadEstimates()` reloads `state.estimates` and notifies `onEstimatesChange()` subscribers. The staged summary adds the number of estimates when the backup has that section.

### Several tabs

Two browser tabs share one `localStorage`. The app listens for the `storage` event (fired only in the *other* tabs) and reloads what guards invoice numbers: the history (and with it the duplicate-number check, the picker and "Duplicate last"), the counter and the number pattern, then refreshes the suggested-number chip. After the history reload it calls `notifyHistoryChange()`, so whatever shows payment state (Home's receivables card, the buyer hint) follows a payment marked in the other tab; payment writes are read-modify-write by snapshot key ([ADR 19](0019-receivables.md) §1). The pattern field is left alone while it has focus. estimates.js does the same for `estimates:v1` and `estimate_valid_days:v1`: it reloads `state.estimates` and notifies its subscribers; the estimate counter is read from storage whenever a number is suggested, so it needs no reload. Every estimate write is read-modify-write by id ([ADR 17](0017-estimates.md) §5). `saveEstimate()` keeps the stored `invoices` list of an existing estimate, because only `noteInvoiceExported()` appends to it, and an editor that was opened before an invoice export would otherwise write its stale copy back. Everything else (seller, buyers, texts, settings) is still read at startup only; the last tab to write wins. The desktop app has a single window, so this never fires there.

## Consequences

Any new persisted key must be added to backup export, sanitize and import. `sanitizeEstimate()` is the only way into `state.estimates`: load, cross-tab reload, backup import and every write go through it, so a field that isn't in it is not stored.
