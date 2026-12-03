# 15. The pipeline reads an invoice object, not the DOM

- Status: accepted
- Date: 2026-12-01

## Context

XML generation, the PDF context, the problem checklist, filenames, PDF metadata and history snapshots used to read form inputs by id. The UI therefore had to keep inputs it no longer showed: the seller `s_*` fields always lived in the DOM, a visually hidden `#r_due` date was kept in sync by the due chips, and a hidden layout `<select>` mirrored the segmented control. Every redesign had to rediscover which hidden inputs carried weight.

## Decision

- `collectInvoice()` is the **only** place that reads the invoice form. It returns a plain object: seller, buyer, number, dates (including the derived due date), currency, tax mode, note, project, category, texts, items, totals from `computeTotals()`, and the invoice settings. `buildXML(invoice)`, `collectInvoiceProblems(invoice)`, `generateInvoicePDF(invoice)` / `buildInvoiceContext(pdfDoc, invoice)`, `embedFacturXIntoPDF(pdfDoc, xml, invoice)`, `resolveFilenamePattern(pattern, invoice)` and `buildHistorySnapshot(invoice)` take that object. Each defaults to a fresh `collectInvoice()` where that makes sense.
- An export collects the invoice **once** and passes the same object through the pre-flight, XML, PDF, metadata, filename and history entry. So an edit made during the async export can't produce a PDF and a history entry that disagree.
- **The seller lives in `state.seller`**, normalised by `normalizeSeller()` (trimmed, country upper-cased, IBAN without spaces). The `s_*` inputs are an edit form only: `startSellerEdit()` fills them from state, Save applies them through `setSeller()`, and Cancel simply hides the form. Unsaved edits therefore affect nothing, neither the invoice, the preview, the checklist nor the line items. `setSeller()` persists the seller, refreshes the chip, filename and preview, and retunes item VAT when the country changed (`{ retuneItems: false }` for backup import).
- **The due date is derived**: `dueDateFor(date)` = issue date (today if empty) + the selected due chip. Nothing stores it in the form, so it can't drift from the chip or the issue date.

- **The invoice object also carries** `docType: 'invoice'`, `estimateRef` (`{ id, number, date }` or `null`, held in invoice.js and shown as a removable banner in Invoice info), `usageRights` (`r_usage_rights`, trimmed) and `terms` (the invoice language's T&C when "also attach to invoices" is on, else `''`). Items never carry the estimate's `optional` flag.
- **The estimate has its own object** ([ADR 17](0017-estimates.md) §7): `collectEstimate()` in estimate-editor.js is the only reader of the estimate form, and `estimateObject(stored)` builds the same object from a stored estimate (export from Home). Greeting and signature come from the invoice boilerplate of the estimate's language (`boilerplateFor()`), totals from `estimateTotals()`.
- **One form, two documents.** `captureInvoiceDraft()` reads the invoice form *raw* (untrimmed buyer fields, the picker, items, number, dates, due days, currency, tax mode, project, category, note, usage rights, estimate reference, language, font, layout and the five boilerplate texts), and `applyInvoiceDraft()` writes such a draft back through the existing setters, without persisting the due days. Opening an estimate stashes the invoice this way, and the stash round-trips the form exactly; an estimate is never written into an invoice field or the other way round (the estimate's own fields are `est_*`).
- **Estimate autosave compares, it doesn't count keystrokes.** Any input, change or click inside the editor schedules a save (800 ms); the save stores only when the estimate's fields differ from what was last applied or saved. That is what makes "a new estimate isn't stored until its first edit" hold for clicks that change nothing (a tab, a preset menu), and what makes flushing cheap enough to do before every export, view change and language change. The status, set from its select, is saved at once; otherwise the stored status and invoice links win over the editor's copy, because Home, the PDF export and invoice exports change them while the editor is not looking. If the open estimate disappeared from storage after it was saved (deleted, or replaced by a backup restore), autosave stops instead of re-creating it.

## Consequences

- No hidden mirror inputs remain. A new invoice field is added to `collectInvoice()` and read from the object, never by id from the pipeline.
- The checklist reports on the saved seller. An invalid IBAN typed into the seller form shows its inline error there, and reaches the checklist once saved.
