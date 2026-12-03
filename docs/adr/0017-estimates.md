# 17. Estimates (Kostenvoranschläge)

- Status: accepted (3.0.0)
- Date: 2026-12-03

## Context

Freelancers quote before they invoice. An estimate (de *Kostenvoranschlag*, fr *devis*) is a second document type next to the invoice: it is kept and edited over days, it is sent, the customer accepts or declines it, and an accepted one becomes an invoice. It is not an e-invoice, so none of the Factur-X machinery applies, but it shares the buyer, the line items, the totals, the three layouts and the export flow.

This record holds the data model, storage keys, status rules, public functions and PDF context. [ADR 18](0018-home-and-navigation.md) covers the new start page and switching between views.

## Decision

### 1. An estimate is a stored document, not a history snapshot

History snapshots are immutable records of something that was exported. An estimate is edited after it was sent (a new date, a reworded option), so it lives in its own list and is **autosaved** while it is edited, like the boilerplate texts: debounced (800 ms) on input, flushed before export, before leaving the editor, before the invoice language changes and on `pagehide`.

A new estimate is **not stored until its first edit**. "New estimate" shows a numbered, unsaved draft. Leaving it untouched leaves nothing behind in the list, and its number is not used up. Its currency, tax mode, font, layout and language come from the invoice draft (the stash while another estimate is open, `invoiceDraftDefaults()`), never from the estimate that happens to be in the form.

### 2. Data model (`v: 1`)

```js
{
  id,                       // crypto.randomUUID()
  v: 1,
  number,                   // from the estimate series, editable
  status,                   // 'draft' | 'sent' | 'accepted' | 'declined' | 'invoiced'
  createdTs, updatedTs,     // ms since epoch
  date,                     // ISO yyyy-mm-dd, local (ADR 5)
  validUntil,               // ISO; default date + estimate_valid_days
  paymentDays,              // integer; becomes the invoice's due days on conversion
  buyerId,                  // saved-customer id or ''
  buyer,                    // snapshot, same shape as collectBuyer()
  items: [{ id, desc, qty, unit, price, vat, optional }],
  deposit: { type: 'none' | 'percent' | 'amount', value },
  currency, mode, project, category, delivery, deliveryEnd,
  invoiceLang,              // always a concrete language: a UI language switch never changes an estimate
  font, layout,
  texts: { intro, closing, usageRights },
  terms,                    // snapshot of the T&C text in invoiceLang
  attachTerms,              // default: true when that T&C text is not empty; switched on when the field is first filled
  acceptanceBlock,          // default true
  note,                     // internal, never printed
  invoices: [{ number, date, ts }],
}
```

- Quantities and prices go through `itemAmount()` exactly like invoice items (ADR 4).
- `invoices` is a list on purpose. A deposit invoice plus a final invoice that deducts it is out of scope for 3.0.0, but the model doesn't have to change for it.
- `sanitizeEstimate()` (estimates.js) is the only gate into `state.estimates`, used on load, on cross-tab reload and on backup import, in the style of `sanitizeHistoryEntry()` (ADR 6): unknown fields dropped, strings coerced, numbers checked with `isFiniteNum`, an unknown `status` becomes `'draft'`, an entry without `id` gets one, an entry that isn't a plain object is dropped.

### 3. Status

```
draft ──PDF export──▶ sent ──manual──▶ accepted | declined
  any ──an invoice made from it is exported──▶ invoiced
```

- `draft → sent` happens **automatically after a successful KV-PDF save** (`downloadBlob()` resolved `true`). An export never moves any other status.
- `accepted`, `declined` (and back to `draft` or `sent`) are set **manually** from the editor's status select or the row menu on Home. `invoiced` cannot be picked by hand.
- `invoiced` is set when an invoice that carries this estimate's `estimateRef` is **exported**: PDF, XML-only or embed, the same three paths that use up an invoice number (ADR 7). Creating the invoice draft changes nothing, and a cancelled save dialog changes nothing. The export appends `{ number, date, ts }` to `invoices` (replacing an entry with the same number, so a correction counts once) and sets `invoiced`, whatever the status was.
- **`expired` is derived, never stored**: `effectiveStatus()` returns `'expired'` when `validUntil < today` and the stored status is `draft` or `sent`. Everything that shows a status (pill, filter, stats) uses `effectiveStatus()`.

### 4. Numbering: a second series

- Own counter and pattern, default **`KV-{yyyy}-{counter:3}`**, same tokens and the same rules as ADR 7 (the counter holds the last used value, recording only advances it, `{counter:N}` pads but never truncates).
- `numbering.js` gains a `series` parameter (`'invoice'` default, `'estimate'`) on the existing functions instead of a copy of them: `getCounterValue(series)`, `setCounterValue(n, series)`, `getNumberPattern(series)`, `saveNumberPattern(pattern, series)`, `suggestNextNumber(series)`, `recordNumber(num, series)`. `recordInvoiceNumber(num)` stays as the invoice wrapper. `resolveNumberPattern()`, `patternToCounterRegex()` and `highestCounterIn()` are already series-free.
- An estimate number is **used up when the estimate is first stored** (its first edit), not at export, because the estimate exists from then on whether it is ever sent or not. Gaps from deleted estimates are acceptable: unlike invoice numbers, estimate numbers have no legal continuity requirement.
- **Numbers stay unique.** A draft keeps the number it was shown with, but if another estimate took that number in the meantime (another tab, a restored backup), the first save gives it the next free number and the editor shows it. Every save records the number, so a number typed higher than the counter advances it.
- Restoring a backup never lowers the estimate counter either (max of current, backup, highest `{counter}` among the restored estimates).

### 5. Storage keys

| Key | Value |
| --- | --- |
| `erechnung:estimates:v1` | `Estimate[]`, newest `createdTs` first |
| `erechnung:estimate_counter:v1` | integer string, last used counter |
| `erechnung:estimate_number_pattern:v1` | pattern string |
| `erechnung:estimate_valid_days:v1` | `14 \| 30 \| 60 \| 90`, default 30 |
| `erechnung:estimate_texts:v1` | `{ [lang]: { intro, closing } }` default texts per invoice language |
| `erechnung:estimate_textpresets:v1` | `{ presets: { intro: [], closing: [] }, selected: { intro, closing } }` |
| `erechnung:estimate_filename:v1` | filename pattern, default `{nr}_{buyer}_{project}` |
| `erechnung:terms:v1` | `{ [lang]: string }` T&C text per invoice language |
| `erechnung:terms_on_invoices:v1` | `'true' \| 'false'`, default false |

- Every write to `estimates:v1` is **read-modify-write by id**: `saveEstimate()` re-reads the stored list, replaces or inserts the one estimate and writes it back. Two tabs editing two different estimates can't overwrite each other; the same estimate in two tabs is last-writer-wins.
- **Cross-tab:** estimates.js listens for `storage` on the estimate keys, reloads `state.estimates` and notifies `onEstimatesChange()` subscribers (Home re-renders). The estimate open in the editor is not reloaded underneath the user; their next autosave wins. If the open estimate was deleted elsewhere, the autosave stops instead of bringing it back, and an error toast says so once, with **Restore** to store it again as it is in the editor (with the next free number if its own was taken meanwhile).
- Existing keys keep their schema. History snapshots only gain **optional** fields (below), so no version bump: older versions ignore them.
- **Backup format 9** adds the optional sections `estimates`, `estimate_counter`, `estimate_number_pattern`, `estimate_valid_days`, `estimate_texts`, `estimate_text_presets`, `estimate_filename`, `terms`, `terms_on_invoices`. As with every later section (ADR 6), a backup without them leaves the current values untouched, so a format-8 backup imports exactly as before. Estimates go through `sanitizeEstimates()`, which also drops repeated ids; the staged summary lists the number of estimates.
- **Restoring closes the open estimate first** (ADR 18 Consequences): its autosave is flushed, the invoice draft comes back from the stash (the invoice editor is shown if the editor was up), and only then does the restore write into the form. The restored record wins, and the invoice number is refilled after the stash, not before.
- **The invoice settings are not the estimate's.** While an estimate is open, the font, layout and invoice language it shows are not written to `font:v1`, `layout:v1` and `invoice_lang:v1`; the estimate stores its own. A reload or backup with an estimate open therefore keeps the invoice defaults.

### 6. Texts, presets and terms

- **Intro and closing** have their own defaults per invoice language (`estimate_texts:v1`) that autosave as the user types, exactly like the invoice boilerplate (ADR 6): what you typed last time is what the next new estimate starts with. Each estimate also stores its own copy in `texts`, which is what its PDF prints. Changing the invoice language in the estimate editor flushes the pending save and loads that language's intro and closing.
- Intro and closing have a **named preset list** analog to the invoice blocks (`estimate_textpresets:v1`, one flat list per block). texts.js generalises its preset code over a block group instead of copying it.
- **Usage rights** (`texts.usageRights`) are free text per estimate, with no default.
- **Greeting and signature** are not duplicated: the estimate PDF uses the invoice boilerplate's greeting and signature for the estimate's language (signature falls back to the seller name, as on invoices).
- **Terms and conditions** are kept per invoice language (`terms:v1`) and edited in two places: the estimate editor and Settings. An estimate stores a **snapshot** (`terms`): taken when the estimate is created, and refreshed whenever its T&C field is edited. Opening an older estimate never re-snapshots it; if its snapshot differs from the current text, the editor says so and offers "Use current terms". Editing the field in the estimate editor writes both the snapshot and the per-language text.
- **"Also attach terms to invoices"** (`terms_on_invoices:v1`, default off) appends the T&C pages of the invoice language to the invoice PDF. Nothing else about the invoice changes; the XML never carries them.

### 7. The estimate object (analog to ADR 15)

`collectEstimate()` (estimate-editor.js) is the only place that reads the estimate editor. It returns the stored fields (section 2) plus what the pipeline needs:

```js
{ ...storedFields, docType: 'estimate',
  seller: { ...state.seller },
  texts: { intro, closing, usageRights, greeting, signature },
  regularItems, optionalItems,            // split by item.optional
  totals: computeTotals(regularItems, mode),
  optionsNet,                             // Σ round2(qty × price) over optionalItems
  deposit: { type, value, amount },       // amount = depositAmount(...)
}
```

`collectEstimateProblems()`, `generateEstimatePDF()`, `resolveEstimateFilename()` and `saveEstimate()` take that object. `saveEstimate()` stores only the fields of section 2 (via `sanitizeEstimate()`).

- **Totals never include optional items.** `computeTotals()` runs on the regular items only (ADR 4 unchanged).
- **Deposit:** `percent` → `round2(totals.grand × value / 100)`, `amount` → `round2(value)` (gross, in the estimate currency), `none` → 0. The value field is read with `parseMoney()`.

The invoice object (ADR 15) gains `docType: 'invoice'`, `estimateRef` (`{ id, number, date }` or `null`), `usageRights` (string, `''` by default) and `terms` (the invoice language's T&C when `terms_on_invoices` is on, else `''`). `buildXML()` reads only `estimateRef` (BT-14, section 12) and ignores the rest.

### 8. Creating an invoice from an estimate

- `estimateToInvoiceDraft(estimate, { itemIds, number, today })` (estimate-to-invoice.js) is a **pure function**. It returns an `InvoiceDraft` and touches neither DOM nor storage:

```js
{ buyer, buyerId,
  items,            // the selected items (itemIds; default: all regular ones), new ids, `optional` removed
  number,           // passed in: the next number of the invoice series
  date: today, delivery, deliveryEnd,
  dueDays,          // = estimate.paymentDays
  currency, mode, project, category,
  note: '',
  usageRights,      // = estimate.texts.usageRights
  estimateRef: { id, number, date },
  invoiceLang, font, layout }
```

- `InvoiceDraft` is also what `captureInvoiceDraft()` returns (plus `texts`, the five boilerplate fields) and what `applyInvoiceDraft()` loads into the form, so conversion and the in-memory invoice stash ([ADR 18](0018-home-and-navigation.md)) share one path.
- **Flow** (`startInvoiceFromEstimate(id)`): flush the autosave → if the estimate has optional items, the item sheet lists every item (regular ones checked, optional ones unchecked, at least one must stay checked) → `requestReplaceInvoice()` (the existing "Discard this invoice?" confirmation when the invoice draft has unsaved work) → `applyInvoiceDraft()` → invoice editor. Every item stays editable afterwards.
- **Due days that aren't a chip value** (an estimate saying 10 days) get an extra active chip, as the VAT select does for an unlisted rate (ADR 5). Applying a draft sets the due days for this invoice **without persisting** them as the default; only a click on a chip persists.
- **Usage rights** land in their own invoice field `r_usage_rights` (Invoice info → Texts, shown when it has text or the invoice has an `estimateRef`), and print as their own block under the totals, the same helper as on the estimate. Not in the XML note (BT-22 would carry them but print nothing) and not in the footnote (a per-language boilerplate default that the next edit would overwrite).
- **The PDF of an invoice with `estimateRef`** prints one line, "Bezug: Kostenvoranschlag {number} vom {date}" (`pdf_estimate_ref`), in every layout. The editor shows the reference in Invoice info with a button that removes it.
- **XML:** an invoice with `estimateRef` carries the estimate number as BT-14 (section 12). Without `estimateRef` the XML is byte-identical to 2.3.
- **History:** the snapshot gains `estimateRef` (top level, for Home's "from KV-…" and search) and `form.estimateRef`, `form.usageRights`. "Duplicate last" and history reload copy `usageRights` but **drop** `estimateRef`: a copy is a new invoice, not the one that settled the estimate.

### 9. PDF

- **No Factur-X.** No XML attachment, no Factur-X XMP, no PDF/A output intent. The estimate PDF gets the Info dictionary (title "Kostenvoranschlag KV-2026-004", author, subject, producer, creator) and a random trailer `/ID` (`finalizeEstimatePDF()`).
- **One renderer per layout**, not three new ones: `ctx.docType` is `'invoice'` or `'estimate'`. For `'invoice'` without `estimateRef`, `usageRights` and `terms`, every layout makes **exactly the same draw calls as before** (checked by comparing page content streams of a fixed set of invoices before and after).
- `buildEstimateContext()` produces the invoice ctx keys (seller, buyer, mode, number, date, delivery, deliveryEnd, currency, currencySym, project, category, intro, greeting, signature, items = the regular items, totals, fmtDate, fmtMoney, countryName, tInvoice), with `due: ''`, `footnote: ''`, `paymentNote` = `pdf_payment_terms_estimate` filled with `paymentDays`, plus:

```js
{ docType: 'estimate', docLabel,          // tI('pdf_estimate_label'); invoices: tI('pdf_invoice_label')
  validUntil, paymentDays,
  optionalItems, optionsNet,
  deposit,                                // { type, value, amount } or null when type is 'none'
  usageRights, closing, acceptanceBlock,
  terms,                                  // '' when attachTerms is off
  estimateRef: null }
```

- Differences for `'estimate'`, in reading order: title label; meta row with "Gültig bis" where the invoice has none (the invoice has no due date in its meta row, so the estimate adds `pdf_valid_until`); items; the **options block** (header "OPTIONEN" with the note that options are not in the total, then the optional rows in the item columns); totals; the **deposit line** under the grand total; usage rights; the payment-terms sentence; closing text; greeting and signature; the **acceptance block** (place/date and signature lines, fr "Bon pour accord"); then the **T&C pages**.
- **Shared helpers** in `src/layouts/shared.js`, styled per layout through parameters: `drawOptionsHeader()`, `drawUsageRights()`, `drawDepositLine()`, `drawAcceptanceBlock()`, `drawTermsPages()`, `measureTermsPages()`, `drawEstimateRefLine()`.
- **Pagination (ADR 9):** the options header and the optional rows join the item flow handed to `paginateItems()`, after the regular items; the header's height is measured with the first option row so it never ends a page alone. Deposit, usage rights, acceptance block and the rest of the closing block are part of the measured closing height. **T&C always start on a new page** after the last item/closing page, with the heading `pdf_terms_title`, a smaller size, paragraphs through `drawJustifiedParagraphs()`, and as many further pages as needed. The "X / Y" total includes the T&C pages (counted by `measureTermsPages()` beforehand), and those pages carry the layout's normal footer and mini-header.
- The same T&C pages are appended to an invoice when its ctx has `terms`.

### 10. Validation

`collectEstimateProblems(estimate)` (checklist.js) is the estimate's only rule list, rendered in the same Validate popover (ADR 10). The invoice rules don't change.

| Rule | Blocking |
| --- | --- |
| Number empty | yes |
| Date empty | yes |
| Buyer name empty | yes |
| No regular (non-optional) item | yes |
| `validUntil` before `date` | yes |
| Font unavailable / characters the font can't print (incl. T&C, usage rights, closing, options) | yes |
| Mode AE without buyer VAT ID ("the invoice will need it") | no |
| `attachTerms` with empty `terms` | no |
| Invalid IBAN | no |

The XML group of the manual run is skipped for estimates.

### 11. Public API

Module ownership follows ADR 16: evaluation only declares, side effects in `setup…()`.

**`src/estimates.js`** (data and persistence)
`ESTIMATE_STATUSES`, `sanitizeEstimate(raw)`, `sanitizeEstimates(list)`, `loadEstimates()`, `listEstimates()`, `getEstimate(id)`, `newEstimateDraft(defaults)`, `saveEstimate(estimate)`, `deleteEstimate(id)` → removed estimate, `restoreEstimate(estimate)`, `duplicateEstimate(id)`, `setEstimateStatus(id, status)`, `markEstimateSent(id)`, `noteInvoiceExported(invoice)`, `effectiveStatus(estimate, today)`, `isExpiringSoon(estimate, today)` (≤ 7 days), `filterEstimates(list, filter, today)` with `'open'` (effective draft/sent/expired), `'accepted'`, `'all'`, `estimateTotals(estimate)`, `depositAmount(deposit, totals)`, `estimateStats(list, today)`, `getEstimateValidDays()`, `setEstimateValidDays(n)`, `onEstimatesChange(fn)`, `setupEstimates()`.

**`src/estimate-to-invoice.js`**: `estimateToInvoiceDraft(estimate, opts)`.

**`src/estimate-editor.js`** (the estimate side of the shared editor)
`collectEstimate()`, `isEstimateOpen()`, `openEstimateId()`, `newEstimate({ from })`, `openEstimate(id, { from, tab })`, `flushEstimateSave()`, `startInvoiceFromEstimate(id, { from })`, `closeConvertSheet()`, `setupEstimateEditor()`.

**`src/invoice.js`** (additions): `captureInvoiceDraft()`, `applyInvoiceDraft(draft)`, `isInvoiceDirty()`, `invoiceDraftSummary()`, `openInvoiceEditor({ from })`, `requestReplaceInvoice(action, { from })`, `requestNewInvoice({ from })`, `requestDuplicateLast({ from })`, `currentEstimateRef()`, `clearEstimateRef()`.

**`src/settings.js`**: `openSettingsModal()`, `closeSettingsModal()`, `setupSettings()`.

**`src/texts.js`** (additions): `estimateDefaultTexts(lang)`, `loadEstimateTextPresets()`, `sanitizeEstimateTextPresets(raw)`, `setupEstimateTextPresetUI()`, `flushEstimateTextsSave()`, `boilerplateFor(lang)`, `getTerms(lang)`, `setTerms(lang, text)`, `termsOnInvoices()`, `setTermsOnInvoices(on)`.

**`src/pdf.js`** (additions): `generateEstimatePDF(estimate)`, `generateEstimatePreviewPDFBytes(estimate)`, `finalizeEstimatePDF(pdfDoc, estimate)`. The Factur-X functions are not touched.

**`src/checklist.js`**: `collectEstimateProblems(estimate)`, `estimatePreflight(trigger, estimate)`.
**`src/export.js`**: `exportEstimatePDF(estimate, trigger)`.
**`src/filename.js`**: `resolveEstimateFilename(pattern, estimate)`, `updateEstimateFilenamePreview()`, `loadEstimateFilenamePattern()`.
**`src/details.js`**: `setDueDays(n, { persist })`.
**`src/history.js`** (now exported): `openHistoryModal()`, `cloneFromHistory(idx)`, `snapshotSearchHaystack(snap)`.
**`src/stats-view.js`** (now exported): `openStatsModal()`.

### 12. XML reference: BT-14

EN 16931 offers BT-12 contract reference, BT-14 sales order reference, BT-17 tender or lot reference and BT-122 supporting document. BT-17 is for public tenders and doesn't fit. BT-12 implies a formal contract. **BT-14** ("an identifier of a referenced sales order, issued by the Seller", `ram:SellerOrderReferencedDocument/ram:IssuerAssignedID` in `ApplicableHeaderTradeAgreement`, after `SellerTaxRepresentativeTradeParty` and before `BuyerOrderReferencedDocument`) is the seller's own reference to what the buyer accepted, and it is in the EN 16931 (Comfort) profile. It is written **only when `estimateRef` exists**, so an invoice without an estimate keeps byte-identical XML. `buildXML()` reads `invoice.estimateRef?.number`; nothing else in xml.js changes.

## Consequences

- Rules that apply to both documents (font coverage, item amounts, totals) must stay shared functions; a fix in one path is a fix in both.
- Any new estimate field goes into section 2, `sanitizeEstimate()`, `collectEstimate()` and the backup, in the same change.
- The invoice pipeline gains four object fields and one optional PDF line, and nothing else. A change that alters an invoice PDF or XML without `estimateRef` is a regression.
