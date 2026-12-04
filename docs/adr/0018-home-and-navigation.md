# 18. Home view and navigation between documents

- Status: accepted (3.0.0)
- Date: 2026-12-03

## Context

Until 2.3 the app was one screen: the invoice form. With estimates ([ADR 17](0017-estimates.md)) there are two document types, a list of stored estimates and the invoice history, and the question "where am I and how do I get back" needs an answer on every screen.

## Decision

### Two views in one card

- **Home** is the default view after the onboarding gate. **Editor** is the existing form plus preview, with a document type, `invoice` or `estimate`.
- Both live in the same card. `#appCard` carries `data-view="home|editor"` and `data-doctype="invoice|estimate"`, set only by `views.js`. CSS hides by those attributes: `.editor-only`, `.home-only`, `.invoice-only`, `.estimate-only`. The header row, with the seller chip in it, serves both views; Home (`#homeView`) takes the grid rows of the tabs, panels and action bar (ADR 14), and the preview column and divider are hidden on Home.
- **Switching never reloads or resets.** The editor is hidden, not cleared, so an invoice in progress survives a trip to Home.
- **One form, two documents.** Buyer, items, project, currency, tax and layout fields are shared by both document types; the estimate's own fields (validity, payment terms, deposit, texts, T&C, acceptance, note, status, filename) are separate `est_*` fields. When an estimate is opened while the form holds an invoice, the invoice is **stashed in memory** (`captureInvoiceDraft()`) and restored by `openInvoiceEditor()`; the stash is the same `InvoiceDraft` shape that converting an estimate produces (ADR 17 §8). An estimate needs no stash, because it autosaves.
- **"Resume draft"** appears on Home when the invoice draft (the form or the stash) has unsaved work (`isInvoiceDirty()`) that differs from what was last exported (`hasUnexportedInvoiceWork()`), with its number and buyer. An exported invoice left in the form is not a draft to resume. The discard confirmation is unchanged: it still asks for any filled form, as before 3.0.
- **Replacing an invoice draft asks first, in the editor.** "New invoice", "Duplicate last", reloading from history and "Create invoice" from an estimate all go through `requestReplaceInvoice(action)`. With unsaved work it switches to the invoice editor, so the user sees what would be lost, and arms the existing inline "Discard this invoice?" confirmation (ADR 5), which lives in the ⋯ menu and opens it; "No" leaves them in the editor with their draft. No second confirmation UI exists.

### Privacy mode

- An eye button in the header, in both views, blurs money amounts, for working where others can see the screen. It covers every place that **displays** an amount: Home, the History, Statistics and legacy payment dialogs, the convert sheet, the buyer tab's history hint, the editor's line totals and totals, and the live preview.
- **Amount fields are blurred until focused:** unit price, deposit, the past-invoice total and the twelve months of the previous-year dialog. A sharp price next to a blurred total would give the total away; the field you are typing in has to be readable. Quantity and VAT rate stay sharp. They are drawn with a transparent colour and a text shadow instead of `filter`, which keeps the field's border sharp.
- **One marker.** Every element that shows an amount carries the class `money` (`moneyHtml()` in scripts); one rule under `html.privacy` blurs it (`22-privacy.css`). A new amount needs the class and nothing else. A translated string with an amount in it is escaped first and the amount inserted as markup, so the rest stays readable. Counts, percentages, dates, names and the bars of the charts stay readable. The chart tooltip, which is only figures, is not shown.
- The preview is a PDF in an iframe, so it is blurred as a whole. WKWebView applies the filter to its PDF view too (checked in the desktop app for 3.3.0).
- It protects against onlookers only. The text is still in the page, and screen readers read it.
- The state persists (`erechnung:privacy:v1`, in the backup as `privacy_mode`), and the pre-paint script in `index.html` applies it, so a reload in public never flashes the figures. The blur switches instantly (ADR 12: no `filter` animation).

### `views.js`

`currentView()`, `currentDocType()`, `showHome({ from })`, `showEditor(docType, { from, tab, fresh })`, `onViewChange(fn)` (returns an unsubscribe function), `updateBreadcrumb()`, `setupViews()`. It owns `data-view` / `data-doctype`. `showHome()` flushes the estimate autosave before it hides the editor. Subscribers are called with `(view, docType)` after the attributes flip and before the entering view animates, so Home renders its lists before it is measured; the preview renders when the editor shows and never while Home is up.

- `index.html` starts with `data-view="home"`, so the first paint is Home and the editor never flashes. `init()` calls `showHome()` once; with the view unchanged it only notifies subscribers, which renders Home. No separate `renderHome()` call is needed at start-up.
- `showEditor()` while the editor is already up does not animate the view. It updates the attributes and the breadcrumb, notifies, and with a changed document type cross-fades the editor content (`'fast'`, opacity only) and moves focus as on entry.
- `fresh: true` marks a new document (focus to its first field); without it focus goes to the active tab. Callers that create something (`newEstimate()`, `requestNewInvoice()`) pass it.
- Anything that sets `r_number` or `est_number` programmatically calls `updateBreadcrumb()` (typing is covered by an `input` listener).
- The breadcrumb and the skip link follow a language switch through a `MutationObserver` on `<html lang>`, which `applyTranslations()` sets. Home re-renders the same way. That keeps `i18n.js` from importing the view modules.

### Home

- **Header.** Since 3.1.1 the header is one row: the title (Home) or breadcrumb (editor) on the left, the actions on the right, on one vertical centre. The actions are [preview toggle, editor only] [privacy toggle] [seller chip] [⋯]; the seller chip left the separate row under the title and sits next to ⋯ in both views, at the same height and radius as the icon buttons so the two read as a group. History and Statistics left the editor header: Home reaches them ("Show all" under Invoices, "Details" in "At a glance"), so two more buttons in the editor only duplicated that. "New invoice" and "Duplicate last" (⌘D) are the first entries of the ⋯ menu in the invoice editor (`.menu-doc`, `editor-only invoice-only`), with the discard confirmation in their place when it is armed. The ⋯ menu itself (language, theme, Help, Backup, Settings, setup, updates) serves both views.
- **Two action tiles**, "New invoice" and "New estimate". Since 3.1.1 the shortcuts live in the tiles' footers instead of a loose row below them: "Duplicate last · number · buyer ⌘D" in the invoice tile (only while `latestExportedSnapshot()` exists; the number and buyer are the invoice that would be copied), and "Resume draft · number · buyer" in the tile of the document type whose draft is open. For invoices that is the existing rule (`hasUnexportedInvoiceWork()`). For estimates it is the estimate the editor still holds (`openEstimateId()`) when it is stored and still a draft (`effectiveStatus() === 'draft'`); it opens with `openEstimate()`. A sent or accepted estimate is already in the list with its own Open button.
  - **No nested buttons.** A tile is a `div` with one primary `<button>` (`.home-tile-main`) whose `::after` covers the whole tile (stretched-link pattern), and the footer buttons sit above it (`z-index`). Tab order is primary, then footer. The primary's focus ring is drawn on the `::after`, so it outlines the whole tile. Press feedback goes only to what is pressed: the tile scales through `:has(.home-tile-main:active)`, a footer button only dims. The tiles share a grid row, so both stay the same height; the footer sits at the bottom (`margin-top: auto`) and is `display: none` while all its buttons are hidden.
- **Open invoices** (3.1, [ADR 19](0019-receivables.md)): a card above the estimates with the open and overdue sums per currency, an aging bar and a list of open, overdue and paid invoices.
- **Estimates**: filter chips Open (effective draft, sent, expired) | Accepted | All, default Open. Rows: number, buyer, project, net amount (regular items), valid until (a hint at ≤ 7 days or expired), status pill, and the actions Open, Create invoice and a menu (set status, duplicate, export PDF, delete). Deleting is immediate and offers **Undo** in the toast instead of a confirmation. Empty state with a short explanation and a button.
- **Invoices**: the history embedded, newest first, with a search field (the same haystack as the History modal) and the newest **8** matches. "Show all (n)" **opens the existing History modal** rather than expanding inline: the modal already has the period filter, deletion, past invoices, clear-all and the auto-save switch, and a second copy of those controls would drift. A row whose snapshot has `estimateRef` shows "from KV-…".
- **Layout (3.1.1).** Home sizes by its own width, not the window's: `.home-view` is the query container `home`, so the desktop app, a half-width window and the browser card all get the layout that fits the space Home really has. Four steps; the content is centred and at most `--home-max` (1840 px) wide, and on Home the header row takes the same width (`justify-self: center`), so the title and the chip line up with the tiles in every step (with overlay scrollbars, see ADR 14). One cap for all steps keeps that alignment a single rule: the header sits outside the `home` container and can't follow its steps.
  - **Wide** (container ≥ 1600 px): tiles across the top, then a main area with "Open invoices" over its full width and "Estimates" and "Invoices" side by side (1:1), and "At a glance" as a sticky 340 px column on the right.
  - **Medium** (1100–1599 px): the three sections stacked in the main column, "At a glance" sticky on the right (300 px). The step fills its width (at most 1599 px), so it needs no cap of its own.
  - **Narrow** (< 1100 px): one column. "At a glance" moves up directly under the tiles as a compact strip (title and "Details" in one row, the figures in three columns), so it is visible without scrolling at half a screen's width; before 3.1.1 it ended up below all lists. Then open invoices, estimates, invoices.
  - **Very narrow** (< 720 px): tiles stacked, figures in two columns.
  - The DOM order is tiles, "At a glance", open invoices, estimates, invoices. That is also the visual order of the focusable controls in every step: in the wide and medium steps the card's only control ("Details") sits at the top of the right column, above the first control of the open invoices (its filter), and estimates come before invoices left to right. So no step reorders focus (ADR 11).
  - **Rows fold by their section's width.** Each `.home-section` is a size container, and its rows become cards without a header row (number and amount, buyer and due/validity/date, actions) below the width their columns need: open invoices < 800 px, estimates < 820 px, invoices < 600 px. In the wide step the estimates therefore show as cards next to the invoices table. The estimate row folds the status pill under the number in table form too, so the buyer and project keep a readable width next to the three actions.
- **Re-rendering.** Home renders on entering it, on `onEstimatesChange()`, on a `storage` event for the history key, on `onHistoryChange()` (exports, payment changes, deletions, past invoices, restores, other tabs) and on `onDayChange()` (the local date changed), when the History modal closes (deleting, clearing and adding past invoices happen there) and on a language switch. Each re-render is a full, cheap innerHTML pass; row actions use event delegation set up once in `setupHome()`.
- **Row actions and focus.** Every row button carries `data-return-key` (`est:<id>:open`, `hist:<ts>:<number>`, …), so focus can find "the same" button after a re-render replaced it. After a delete, focus moves to the row that took its place, then to the empty-state button, then to the section heading. Undo focuses the restored row.
- **Search** uses `snapshotSearchHaystack()` with the History modal's token rule (every token must match). "Show all (n)" counts the matches, resets the History modal's payment filter to all and copies the query into the modal's search field before opening it.
- **At a glance**: net revenue this year and this month, number of invoices this year, the overdue sum (3.1, ADR 19), the net sum of open estimates (effective `draft` and `sent`, not expired) and the acceptance rate. "Details" opens the Statistics modal. `computeHomeStats(history, estimates, today)` (home-stats.js) is pure. The invoice count covers every currency; the money figures are in the leading currency (most invoices this year, then the currency of open estimates, then EUR), and the note lists the other currencies with invoices this year or open estimates.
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
- The exit uses `'fast'`, the entry `'default'`: the outgoing view is mostly gone before the incoming one is legible, which keeps the cross-dissolve from showing two layouts at half opacity. The header row changes with the attributes; only the parts that change (title vs breadcrumb, the view-specific buttons) fade in (`'fast'`), while the seller chip and ⋯ stay still (ADR 12).
- **Reduced motion:** a short cross-fade, no scale. `ElementMotion` already turns transforms into jumps, so the scale targets are dropped under reduced motion (a jump to 1.02 on a still visible layer is a visible jolt); only opacity moves.

### Keyboard

| Key | Where | Action |
| --- | --- | --- |
| `0` | outside text fields, no modal | Home |
| `e` | outside text fields, no modal | New estimate |
| `1` `2` `3` | editor only | Tabs (unchanged) |
| ⌘/Ctrl+Enter | editor | invoice: Create PDF (unchanged); estimate: KV as PDF. Nothing on Home |
| ⌘D / Ctrl+D | anywhere, no modal | Duplicate last (switches to the invoice editor) |
| ⌘Z / Ctrl+Z | outside text fields, no modal | Runs the Undo of the newest toast that offers one; otherwise left alone |
| `?`, Esc | anywhere | unchanged |

Bare keys follow the existing rule (ADR 11): never while typing, never with a modal open, and also not while the estimate row menu, the open-invoice row menu or the paid popover is open (their keys own the keyboard then). ⌘/Ctrl+Enter on Home does nothing and leaves the event alone. `0` sits next to the tab numbers; `e` avoids the browser and macOS shortcuts that every ⌘/Ctrl+Shift combination collides with somewhere (Firefox's ⌘⇧E network panel, ⌘⇧H home page). Esc closes the estimate row menu like the other menus and never navigates. The Help topic "Keyboard shortcuts" lists all of them.

## Consequences

- Anything that writes into the shared form must first make sure the editor holds the right document (`openInvoiceEditor()` or `openEstimate()`), or it writes invoice data into an estimate.
- New header controls must say whether they are `editor-only`, `home-only` or both.
