# 8. History, statistics and YoY

- Status: accepted
- Date: 2026-12-01

## Decision

### History snapshots

- Each entry is a full form snapshot (schema v1) plus denormalised fields: `total` (gross) and, since 2.2, `net` and `tax` straight from `computeTotals()`, the same EN 16931 per-rate-group computation as the invoice itself. Statistics, the quarterly breakdown and the CSV all read them through `snapshotNetTax()`, which falls back to recomputing from `form.items` (or gross-as-net when there are no items) for snapshots saved before 2.2. A snapshot without `form.taxmode` counts as mode `S` everywhere, in that recomputation and in the quarterly bucket alike; before, it was bucketed as S but recomputed with no VAT. The **seller is snapshotted too**, so later master-data changes can't silently rewrite past invoices. Entries are capped at `HISTORY_LIMIT` (1000), newest first, and the oldest is dropped.
- **One number, one snapshot.** When `recordHistoryEntry()` finds a snapshot with the same number and the same buyer (a correction, see [ADR 10](0010-validation.md)), it replaces that snapshot in place instead of adding a second one, so KPIs, the quarterly breakdown and the CSV count a re-exported invoice once. A hand-entered past invoice with that number and buyer is replaced the same way.
- With history disabled, new invoices aren't recorded but existing entries stay accessible.
- Status is `'exported'` (generate path and embed path) or `'draft'` (manual past-invoice entries). The legacy `imported` flag is still read as a fallback, and the schema leaves room for later stages (e.g. `'paid'`).
- **Estimate reference.** A snapshot of an invoice made from an estimate carries `estimateRef` (`{ id, number, date }`) at the top level, for Home's "from KV-…" and search, and as `form.estimateRef`, plus `form.usageRights` when the invoice has usage rights ([ADR 17](0017-estimates.md) §8). The fields are only written when they have a value, so a snapshot of an ordinary invoice is unchanged and older versions ignore them. `sanitizeHistoryEntry()` keeps an `estimateRef` only as a plain object with string `id`, `number` and `date` (reduced to those three), and `form.usageRights` only as a non-empty string.
- **Cloning a snapshot** overwrites the whole form, including the buyer. The issue date resets to today, delivery stays empty for explicit entry, the due date recomputes from the chip, and the number is auto-assigned. The estimate reference is dropped (`clearEstimateRef()`): a copy is a new invoice, not the one that settled the estimate. Usage rights are copied, and the due days go back to the stored default. A reload from history, from the History modal as from Home, goes through `requestReplaceInvoice()`: it switches to the invoice editor, so it never writes into an open estimate, and with unsaved work it asks "Discard this invoice?" first, like New invoice ([ADR 18](0018-home-and-navigation.md)). Before 3.0 the modal's Load overwrote the form without asking.
- **Past invoices** (created outside the tool) can be added so statistics cover the full year. They carry `imported: true`, the gross total and the `net`/`tax` split derived from the entered VAT rate (tax = gross − net, so the two always add up), and **no line items**. Cloning one restores buyer and project but leaves the items empty, and keeps the current boilerplate texts and invoice language, because the snapshot has none.
- **Duplicate last (⌘D)** clones the newest snapshot whose status is `exported`, never a hand-entered past invoice, and is disabled while there is none.

### Statistics

- Grouped **per currency, no FX conversion**. Multi-currency totals stay in separate blocks.
- Periods: `last_month` is a **rolling 30 days**, not the calendar month. `last3`/`last6`/`last12` are calendar months including the current one, `ytd` is 1 Jan to today, `last_year` is the previous calendar year, and `all` is everything. Snapshots without a date fall back to their save timestamp.
- The monthly chart aligns `ytd` and `last_year` to Jan–Dec (future months stay at 0) to match the KPIs and how people think of "this year". Every other period shows 12 rolling months.
- The tax KPI gets **no YoY arrow when the previous period's tax was zero**. For a mostly reverse-charge freelancer that comparison means nothing.
- CSV export is "what you see": the overview gives the period's snapshots, quarters gives that year's breakdown, and a buyer drill-down gives that buyer's invoices. The format is UTF-8 **with BOM** (so Excel reads umlauts), **semicolon**-separated (so European Excel doesn't fight comma decimals), with every field quoted and CRLF line endings per RFC 4180. Amounts use a **decimal comma** whatever the UI language, because with a `;` separator German and French Excel read `12.10` as a date. A text field that starts with `=`, `+`, `-`, `@`, tab or CR is prefixed with `'` so a spreadsheet doesn't run it as a formula (a buyer named `=HYPERLINK(…)`); numbers such as `-12,10` are left alone. Column headers and the Source values (`manual`/`generated`) follow the UI language like every other label; the tax-mode column keeps the EN 16931 codes (`S`, `AE`, …).

### YoY comparison and backfill

- Comparison windows: `ytd` → the same span a year earlier; `last_month` → the same 30 days shifted back 365; `last3/6/12` → the same months shifted back 12; `all` → no comparison.
- **Backfill** (`yoyData`, `{ CUR: { YEAR: number[12] } }`, gross, zero-filled) covers years before the tool was used. It also counts toward the overview totals and chart (`referenceMonths`). The rolling 30-day window gets none, because a monthly sum can't be split.
- **History always wins** per (year, month). A backfilled month is ignored once a real snapshot exists for it, so a partial year can be backfilled and real data fills in later without re-editing.
- Backfill has no line items, so it counts 1:1 into net and gross, adds no tax and doesn't affect the invoice count or average.
- The chart draws the previous year as an **outlined** bar beside the current one (each half width, sharing one slot), and the scale covers both years. The outline is inset by half the stroke width so its outer size matches a filled bar. Without the inset it sat half a pixel below the baseline.
