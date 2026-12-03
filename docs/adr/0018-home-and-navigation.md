# 18. Home view and navigation between documents

- Status: proposed (contract for the 3.0.0 estimates work)
- Date: 2026-12-03

## Context

Until 2.3 the app was one screen: the invoice form. With estimates ([ADR 17](0017-estimates.md)) there are two document types, a list of stored estimates and the invoice history, and the question "where am I and how do I get back" needs an answer on every screen.

## Decision

### Two views in one card

- **Home** is the default view after the onboarding gate. **Editor** is the existing form plus preview, with a document type, `invoice` or `estimate`.
- Both live in the same card. `#appCard` carries `data-view="home|editor"` and `data-doctype="invoice|estimate"`, set only by `views.js`. CSS hides by those attributes: `.editor-only`, `.home-only`, `.invoice-only`, `.estimate-only`. The header row and the seller chip stay where they are and serve both views; Home (`#homeView`) takes the grid rows of the tabs, panels and action bar (ADR 14), and the preview column and divider are hidden on Home.
- **Switching never reloads or resets.** The editor is hidden, not cleared, so an invoice in progress survives a trip to Home.
- **One form, two documents.** Buyer, items, project, currency, tax and layout fields are shared by both document types; the estimate's own fields (validity, payment terms, deposit, texts, T&C, acceptance, note, status, filename) are separate `est_*` fields. When an estimate is opened while the form holds an invoice, the invoice is **stashed in memory** (`captureInvoiceDraft()`) and restored by `openInvoiceEditor()`; the stash is the same `InvoiceDraft` shape that converting an estimate produces (ADR 17 §8). An estimate needs no stash, because it autosaves.
- **"Resume draft"** appears on Home when the invoice draft (the form or the stash) has unsaved work (`isInvoiceDirty()`), with its number and buyer.
- **Replacing an invoice draft asks first, in the editor.** "New invoice", "Duplicate last", reloading from history and "Create invoice" from an estimate all go through `requestReplaceInvoice(action)`. With unsaved work it switches to the invoice editor, so the user sees what would be lost, and arms the existing inline "Discard this invoice?" confirmation (ADR 5); "No" leaves them in the editor with their draft. No second confirmation UI exists.

### `views.js`

`currentView()`, `currentDocType()`, `showHome({ from })`, `showEditor(docType, { from, tab, fresh })`, `onViewChange(fn)` (returns an unsubscribe function), `updateBreadcrumb()`, `setupViews()`. It owns `data-view` / `data-doctype`. `showHome()` flushes the estimate autosave before it hides the editor. Subscribers are called with `(view, docType)` after the attributes flip and before the entering view animates, so Home renders its lists before it is measured; the preview renders when the editor shows and never while Home is up.

- `index.html` starts with `data-view="home"`, so the first paint is Home and the editor never flashes. `init()` calls `showHome()` once; with the view unchanged it only notifies subscribers, which renders Home. No separate `renderHome()` call is needed at start-up.
- `showEditor()` while the editor is already up does not animate the view. It updates the attributes and the breadcrumb, notifies, and with a changed document type cross-fades the editor content (`'fast'`, opacity only) and moves focus as on entry.
- `fresh: true` marks a new document (focus to its first field); without it focus goes to the active tab. Callers that create something (`newEstimate()`, `requestNewInvoice()`) pass it.
- Anything that sets `r_number` or `est_number` programmatically calls `updateBreadcrumb()` (typing is covered by an `input` listener).
- The breadcrumb and the skip link follow a language switch through a `MutationObserver` on `<html lang>`, which `applyTranslations()` sets. Home re-renders the same way. That keeps `i18n.js` from importing the view modules.

### Home

- **Header** as before (seller chip, overflow menu with language, theme, Help, Backup, Settings, setup, updates). The editor-only header buttons (new, duplicate, history, stats, preview toggle) are hidden on Home, because Home has its own entry points for them.
- **Two action tiles**, "New invoice" and "New estimate", and below them, quieter, "Duplicate last invoice" and "Resume draft".
- **Estimates**: filter chips Open (effective draft, sent, expired) | Accepted | All, default Open. Rows: number, buyer, project, net amount (regular items), valid until (a hint at ≤ 7 days or expired), status pill, and the actions Open, Create invoice and a menu (set status, duplicate, export PDF, delete). Deleting is immediate and offers **Undo** in the toast instead of a confirmation. Empty state with a short explanation and a button.
- **Invoices**: the history embedded, newest first, with a search field (the same haystack as the History modal) and the newest **8** matches. "Show all (n)" **opens the existing History modal** rather than expanding inline: the modal already has the period filter, deletion, past invoices, clear-all and the auto-save switch, and a second copy of those controls would drift. A row whose snapshot has `estimateRef` shows "from KV-…".
- **Layout.** At full width the tiles span the top, the two lists sit in the main column and "At a glance" is a sticky card on the right. In one column (≤ 1100 px) the card moves below the lists, because the lists are what Home is for. The estimate row folds the status pill under the number, so the buyer and project keep a readable width next to the three actions. Below 900 px rows become two-line cards without a header row.
- **Re-rendering.** Home renders on entering it, on `onEstimatesChange()`, on a `storage` event for the history key, when the History modal closes (deleting, clearing and adding past invoices happen there) and on a language switch. Each re-render is a full, cheap innerHTML pass; row actions use event delegation set up once in `setupHome()`.
- **Row actions and focus.** Every row button carries `data-return-key` (`est:<id>:open`, `hist:<ts>:<number>`, …), so focus can find "the same" button after a re-render replaced it. After a delete, focus moves to the row that took its place, then to the empty-state button, then to the section heading. Undo focuses the restored row.
- **Search** uses `snapshotSearchHaystack()` with the History modal's token rule (every token must match). "Show all (n)" counts the matches and copies the query into the modal's search field before opening it.
- **At a glance**: net revenue this year and this month, number of invoices this year, the net sum of open estimates (effective `draft` and `sent`, not expired) and the acceptance rate. "Details" opens the Statistics modal. `computeHomeStats(history, estimates, today)` (home-stats.js) is pure. The invoice count covers every currency; the money figures are in the leading currency (most invoices this year, then the currency of open estimates, then EUR), and the note lists the other currencies with invoices this year or open estimates.
  - Revenue uses the same snapshots and `snapshotNetTax()` as the Statistics modal (ADR 8), including hand-entered past invoices; YoY backfill is not counted, because it has no month-level net/gross split worth showing in a single figure.
  - **Estimates never count as revenue.**
  - **Currencies:** no FX conversion (ADR 8). The card shows the currency with the most invoices this year (ties: EUR first, then alphabetical) and names the other currencies, which the Statistics modal breaks down.
  - **Acceptance rate** over estimates dated this year: (accepted + invoiced) / (accepted + invoiced + declined + expired). Expired counts as a no: nobody answered in time. Shown as "—" with nothing decided.

### Wayfinding

- In the editor the title becomes a **breadcrumb**: "Start / Rechnung 2026-00042" or "Start / Kostenvoranschlag KV-2026-004". "Start" is a button back to Home, the current document is `aria-current="page"`, and the number follows the number field as it is typed. The document type is also visible in the tab label (`tab_details` vs `tab_details_estimate`), the action bar and the preview.
  - Markup: `#appTitle` is Home's `<h1>` (`home-only`, `tabindex="-1"`, the focus fallback). `#crumbNav` is a `<nav>` with an `<ol>`; its current item is the editor's `<h1 id="crumbDoc">`, so each view has exactly one `<h1>` in the accessibility tree. An unnumbered document shows `crumb_untitled` in the faint colour.
- **Focus:** entering the editor moves focus to the first field of its first tab (a new document) or to the tab list (an opened one); returning to Home moves focus back to the tile or row that opened the editor, or to the Home heading when that element is gone (ADR 11: focus never falls back to `<body>`). The skip link targets `#homeView` on Home and `#tabPanels` in the editor.

### Motion (ADR 12)

- The editor **opens from where it was invoked**: the tile or list row is the `transform-origin`; the editor area scales from 0.96 and fades in while Home recedes (scale 1 → 1.02, fading out). **Back reverses the same path**, to the same origin, and either direction can interrupt the other (springs, `'default'`, no bounce). Only `transform` and `opacity` move.
- Opening from somewhere without a visible origin (shortcut, breadcrumb) uses the centre of the visible part of the card. The origin is stored on entry and reused on the way back, whatever triggered the return.
- **How both views share the grid rows.** Home and the editor parts (`#tabs`, `#tabPanels`, the action bar, `#previewPane`) occupy the same space, and the preview column is hidden on Home, so the outgoing view would reflow into the new layout. It is therefore **frozen**: measured at its layout box (offsets, not the transformed rect), positioned absolutely at that box inside `#appCard`, marked `.view-leaving` (exempt from the `display: none` rules) and `inert`. When its exit settles it is unfrozen and hidden. An interrupted transition unfreezes the element that comes back; it returns to the same box, and its springs continue from their current values. Each editor part gets its own `transform-origin` computed from the shared point, which scales the group about one point.
- The exit uses `'fast'`, the entry `'default'`: the outgoing view is mostly gone before the incoming one is legible, which keeps the cross-dissolve from showing two layouts at half opacity. The header row (title vs breadcrumb, the editor-only buttons) changes with the attributes and fades in once (`'fast'`).
- **Reduced motion:** a short cross-fade, no scale. `ElementMotion` already turns transforms into jumps, so the scale targets are dropped under reduced motion (a jump to 1.02 on a still visible layer is a visible jolt); only opacity moves.

### Keyboard

| Key | Where | Action |
| --- | --- | --- |
| `0` | outside text fields, no modal | Home |
| `e` | outside text fields, no modal | New estimate |
| `1` `2` `3` | editor only | Tabs (unchanged) |
| ⌘/Ctrl+Enter | editor | invoice: Create PDF (unchanged); estimate: KV as PDF. Nothing on Home |
| ⌘D / Ctrl+D | anywhere, no modal | Duplicate last (switches to the invoice editor) |
| `?`, Esc | anywhere | unchanged |

Bare keys follow the existing rule (ADR 11): never while typing, never with a modal open, and also not while the estimate row menu is open (its arrow keys own the keyboard then). ⌘/Ctrl+Enter on Home does nothing and leaves the event alone. `0` sits next to the tab numbers; `e` avoids the browser and macOS shortcuts that every ⌘/Ctrl+Shift combination collides with somewhere (Firefox's ⌘⇧E network panel, ⌘⇧H home page). Esc closes the estimate row menu like the other menus and never navigates. The Help topic "Keyboard shortcuts" lists all of them.

## Consequences

- Anything that writes into the shared form must first make sure the editor holds the right document (`openInvoiceEditor()` or `openEstimate()`), or it writes invoice data into an estimate.
- New header controls must say whether they are `editor-only`, `home-only` or both.

## Appendix: implementation contract (removed when 3.0.0 is integrated)

### New DOM ids

**Shell / navigation (C)**: `homeView`, `crumbNav`, `crumbHome`, `crumbDoc`, `appTitle`, `openSettings` (overflow menu item; wired by `settings.js`).

**Home (C)**: `tileNewInvoice`, `tileNewEstimate`, `homeDuplicateLast`, `homeResumeDraft`, `homeResumeHint`, `homeEstimatesTitle`, `estimateFilter` (buttons `data-filter="open|accepted|all"`), `estimateList`, `estimateEmpty`, `estimateEmptyCta`, `estimateRowMenu` (one shared menu, `layer('estimateRowMenu')`), `homeInvoicesTitle`, `homeHistorySearch`, `homeHistoryList`, `homeHistoryEmpty`, `homeHistoryAll`, `homeStats`, `homeStatYearNet`, `homeStatMonthNet`, `homeStatCount`, `homeStatOpenEstimates`, `homeStatAcceptRate`, `homeStatAcceptHint`, `homeStatsCurrencyNote`, `homeStatsDetails`.

**Estimate editor (D)**: tab label spans in `tab-btn-details` (`.invoice-only` / `.estimate-only`); `estimateDetails` (section in `tab-details`), `est_number`, `est_date`, `estValidChips` (`data-days` 14/30/60/90), `est_valid_until`, `estPaymentChips` (`data-days` 14/30/60/90), `estPaymentDisplay`, `est_deposit_type`, `est_deposit_value`, `estDepositDisplay`, `est_intro`, `est_closing`, preset controls `estPresetSelect_<b>`, `estPresetDelete_<b>`, `estPresetSaveRow_<b>`, `estPresetSaveLink_<b>`, `estPresetNaming_<b>`, `estPresetName_<b>`, `estPresetNameSave_<b>`, `estPresetNameCancel_<b>` for `<b>` = `intro` | `closing`; `est_usage_rights`, `est_terms`, `estTermsOutdated`, `estTermsRefresh`, `est_attach_terms`, `est_acceptance`, `est_note`, `est_status`, `estInvoicesList`, `est_filename`, `estFilenameChips`, `estFilenamePreview`. Items: a checkbox `data-k="optional"` per row, `estOptionsRow` / `t_options`, `estDepositRow` / `t_deposit` in the totals block. Invoice side: `invoiceEstimateRef`, `invoiceEstimateRefText`, `removeEstimateRef`, `r_usage_rights`, `usageRightsBlock`, extra due chip rendered into `dueChips`. Action bar: `btnEstimatePDF`, `btnEstimateToInvoice`. Item sheet: `convertSheet`, `convertSheetClose`, `convertItemList`, `convertSheetConfirm`, `convertSheetCancel`, `convertSheetError`. Settings: `settingsModal`, `settingsClose`, `set_terms_lang`, `set_terms`, `set_terms_on_invoices`, `set_est_number_pattern`, `setEstPatternChips`, `saveEstNumberPattern`, `setEstPatternPreview`.

### New I18N keys

All in `strings.js` for `de`, `en` and `fr` with final texts: `view_home`, `crumb_aria`, `crumb_invoice`, `crumb_estimate`, `crumb_untitled`, `skip_to_content`, `home_*`, `est_filter_*`, `aria_est_filter`, `est_col_*`, `est_valid_*`, `est_status_*`, `est_action_*`, `aria_est_row_menu`, `est_menu_*`, `est_empty_*`, `toast_undo`, `msg_estimate_*`, `msg_invoice_from_estimate`, `tab_details_estimate`, `sec_estimate`, `sec_est_texts`, `sec_terms`, `f_est_*`, `est_deposit_*`, `aria_est_*`, `f_terms*`, `terms_*`, `f_attach_terms`, `f_acceptance_block`, `est_linked_*`, `f_optional`, `aria_item_optional`, `th_optional`, `total_options`, `total_deposit`, `btn_estimate_pdf`, `invoice_estimate_ref`, `btn_remove_estimate_ref`, `convert_*`, `validate_est_*`, `menu_settings`, `settings_*`, `kbd_*`, `pdf_estimate_label`, `pdf_doc_title_estimate`, `pdf_doc_subject_estimate`, `pdf_valid_until`, `pdf_payment_terms_estimate`, `pdf_options`, `pdf_options_note`, `pdf_deposit`, `pdf_deposit_percent`, `pdf_usage_rights`, `pdf_terms_title`, `pdf_acceptance_*`, `pdf_estimate_ref`, `est_default_*`, `est_preset_*`. A key that turns out to be missing is reported, not added by the agent.

### Ownership

| Agent | Owns |
| --- | --- |
| A Data | `estimates.js`, `estimate-to-invoice.js`, `numbering.js` (series), `backup.js`, `history.js` (estimateRef in the snapshot, `sanitizeHistoryEntry`, `cloneFromHistory` through `openInvoiceEditor()`), ADR 6/7/8 |
| B PDF | `layouts.js`, `layouts/*.js`, `pdf.js` (estimate functions, ctx; not the Factur-X functions), `xml.js` (BT-14 only), `examples/`, ADR 4 (BT-14), ADR 9 |
| C Home | `views.js`, `home.js`, `home-stats.js`, `shell.js` (views, shortcuts, Esc, modal closers), `toast.js` (undo action), `layers.js` (row menu entry), `index.html` (header, breadcrumb, `#homeView`, overflow item), `styles/03,04,13,16` + new `styles/18-home.css`, `styles/19-views.css`, `styles.css` imports, `help-content.js`, ADR 11/12/14/16/18 |
| D Editor | `estimate-editor.js`, `settings.js`, `invoice.js`, `items.js`, `details.js`, `texts.js`, `checklist.js`, `inline-validation.js`, `export.js`, `filename.js`, `preview.js`, `index.html` (tabs, panels, action bar, `#convertSheet`, `#settingsModal`), `styles/06,08–12,14` + new `styles/20-estimate-editor.css`, ADR 5/10/13/15/17 |
| Integration | `main.js`, `strings.js`, `state.js`, `CLAUDE.md`, `CHANGELOG.md`, `package.json` |
