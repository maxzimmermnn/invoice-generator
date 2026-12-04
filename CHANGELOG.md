## [3.3.0] - 2026-12-04

### Added

- **Privacy mode.** The new eye button in the header blurs amounts, so you can work where others can see your screen: on the start page, in History and Statistics, in the dialogs, in the editor's totals and in the live preview. Price and amount fields become readable only while you type in them. It stays on until you switch it off, and is part of the backup.

### Fixed

- Narrow windows no longer show the preview button, which had no preview to switch there.

## [3.2.1] - 2026-12-04

### Changed

- **A new invoice starts from your last export.** Buyer country, tax mode and currency are taken from the invoice you exported most recently. Before your first export, the buyer country follows the selected language (German: DE, English: GB, French: FR) and the tax mode is standard VAT.

### Fixed

- A new invoice no longer starts with France and reverse charge.
- The seller form shows VAT ID and country, and the other short fields, side by side again. The IBAN keeps a row of its own.

## [3.2.0] - 2026-12-04

### Changed

- **A quieter interface.** The red is now kept for creating, selecting
  and overdue invoices. Everyday actions such as "Paid", "Open", "Load"
  and "Show all" are plain text, and the preview button no longer looks
  like a warning.
- **Easier to read.** Labels and table headings are in sentence case
  instead of capitals, there is much less bold text, fewer type sizes
  and nothing smaller than 11 px.
- **Even spacing and one set of icons** across all screens, with buttons
  and fields at matching heights.
- **Statistics chart:** past months are grey, only the current month is
  highlighted.
- The invoice list no longer badges every invoice as "Exported"; only
  drafts are marked.
- Shorter wording for the search and customer fields and for "Rerun
  setup" in the seller menu.

### Fixed

- Opening Help, Backup or another dialog from the keyboard no longer
  draws a blue frame around the whole dialog.
- "Save pattern" is capitalised in English and French.

## [3.1.1] - 2026-12-03

### Changed

- **Slimmer editor header.** History and Statistics left the editor
  header; the start page reaches both ("Show all" under Invoices,
  "Details" in "At a glance"). "New invoice" and "Duplicate last" (still
  ⌘/Ctrl+D) moved into the ⋯ menu of the invoice editor.
- **Seller identity in the header.** The identity chip sits at the top
  right next to the ⋯ menu on the start page and in the editor, instead
  of a separate row under the title. In tight windows it drops the VAT
  ID first, then shortens the name, then shows only the initials; the
  full text stays in the tooltip. Its menu opens right below it and
  never runs out of the window.
- **The start page uses wide windows.** On large screens the open
  invoices span the width, estimates and invoices sit side by side and
  "At a glance" has its own column; in narrow windows "At a glance"
  moves up under the tiles as a compact strip.
- **Shortcuts in the tiles.** "Duplicate last" (with the number and
  customer it will copy) and "Resume draft" are now part of the "New
  invoice" and "New estimate" tiles. "Resume draft" also appears for an
  estimate draft that is still open.
- Consistent corner radii throughout, and field underlines that line up
  across a row, including date fields.

## [3.1.0] - 2026-12-03

### Added

- **Open and overdue invoices.** A new card on the start page shows what
  is still owed: the open total and how much of it is overdue, per
  currency, how long the oldest has been waiting, and an aging overview
  (1–30, 31–60, over 60 days). The list below shows open, overdue and
  paid invoices with "due in 5 days", "due today" or "9 days overdue".
  Nothing is connected to your bank or e-mail: you mark payments
  yourself.
- **Mark as paid** with the date the money arrived, **mark as void**, or
  **reopen** (also from the History dialog). Every change can be undone
  from the notification or with ⌘/Ctrl+Z.
- **Older invoices** from before this version have no payment status and
  don't count until you sort them: mark everything before a date as
  paid in one go, tick them off one by one, or decide later.
- **Open** loads an exported invoice into the editor exactly as it was,
  with its number and dates, for example to correct it.
- The History dialog shows each invoice's payment status and filters by
  it. The customer hint in the editor mentions open and overdue
  invoices, and the overview card shows the overdue total.
- The start page notices when the date changes, so an app left open
  overnight shows the right due dates in the morning.

### Changed

- The history limit (1000 entries) never removes an open invoice. It
  drops hand-entered past invoices first, then paid and voided ones,
  then old ones without a payment status.

## [3.0.0] - 2026-12-03

### Added

- **Estimates (Kostenvoranschläge, devis).** A second document next to
  the invoice, with its own number series (`KV-{yyyy}-{counter:3}` by
  default). Estimates save as you type, carry a validity date, payment
  terms, an optional deposit on acceptance, usage rights, a closing text
  and an acceptance block with signature lines, and print in all three
  layouts. Optional items are listed in their own block and stay out of
  the total. Status: draft, sent (set when you export the PDF), accepted
  or declined (set by you), invoiced (set when an invoice made from it is
  exported); expired is shown when the validity date has passed.
- **Turn an estimate into an invoice** with one click. Pick which items
  to bill; customer, items, currency, tax mode, project, layout and
  payment terms are carried over, and everything stays editable. The
  invoice PDF names the estimate it is based on, and the e-invoice XML
  carries its number as the sales order reference (BT-14).
- **Terms and conditions** per invoice language, edited in the estimate
  or in the new Settings dialog. They start on a page of their own after
  the estimate. They can also be attached to invoices (off by default).
- **A start page.** New invoice and new estimate, your estimates with
  filters (open, accepted, all) and quick actions, your recent invoices
  with search, and a small overview of this year's and this month's net
  revenue, open estimates and the acceptance rate. A breadcrumb in the
  editor leads back. Unsaved invoice work waits for you under "Resume
  draft".
- **Shortcuts:** `0` for the start page, `e` for a new estimate.
- **Deleting an estimate can be undone** from the notification, or with
  ⌘/Ctrl+Z while it shows.

### Changed

- **Loading an invoice from the History dialog asks first** when the
  form has unsaved work, like New invoice and Duplicate last.
- Backups use format 9 and include estimates, their settings and the
  terms. Older backups import as before.
- Dates in the app use the same two-digit format everywhere
  (06.12.2026), and key hints show Ctrl (Strg) instead of ⌘ outside
  macOS.

## [2.3.0] - 2026-12-02

### Changed

- **Invoice numbers can't be used twice.** Exporting a number that is
  already in your history for a different buyer is blocked. Exporting it
  again for the same buyer replaces the earlier entry. Embedding into a
  PDF and XML-only exports now use up the number too, and restoring a
  backup never lowers your counter.
- **Invalid e-invoices are stopped before export.** A 0 % line on a
  standard-rated invoice, a negative unit price, a billing period that ends
  before it starts, a missing seller VAT ID (standard rate only) or a
  character the invoice font can't print now blocks the export with a
  message that takes you to the field.
- **Restoring a backup shows what changes.** Seller, bank and numbering
  differences are listed before you confirm, and a failed restore leaves
  your data as it was.
- **CSV exports** always use a decimal comma and `;`, follow the UI
  language, and can't run formulas when opened in a spreadsheet.
- **⌘D asks before replacing unsaved work**, and Ctrl+D is left alone on
  macOS. Esc closes the dialog on top; 1/2/3 and ? no longer fire inside
  dialogs.
- **Embedding into a PDF that isn't PDF/A** warns you and no longer claims
  PDF/A in the result.
- **Several tabs stay in step.** History, the number pattern and the next
  number update when another tab changes them.

### Fixed

- **Prices like "1.500"** are read as 1500, and an invalid amount stays in
  the field instead of turning into 0.
- **Rounding:** half cents now round up, the same way for negative amounts.
- **XML fixes:** VAT IDs are left out for out-of-scope invoices,
  VAT IDs are normalised, French SIREN/SIRET numbers get the right scheme,
  the payment account carries the seller's name, the reverse-charge note
  is tagged correctly, and the start date is only sent when you entered
  one.
- **PDF fixes:** umlauts in the PDF metadata, the buyer's VAT ID on DIN 5008
  invoices, negative VAT groups, tabs and narrow spaces, overlong words and
  long party names now wrap. Embedding replaces an existing
  `factur-x.xml` instead of adding a second one.
- **"Next number"** increments the counter in your pattern, and rerunning
  setup keeps your numbering and seller details.
- **"Duplicate last"** copies the last exported invoice and keeps your
  settings.
- **Text you just typed** is saved before you switch language or close the
  app.
- **Keyboard and screen readers:** focus returns to the menu button after a
  dialog and to the next row after deleting an item; the note, preset,
  delivery and pattern fields have names; form field borders are easier to
  see.
- **The desktop app** has a Content Security Policy.

## [2.2.0] - 2026-12-01

### Changed

- **Seller details change only when you save them.** Edits in the seller
  menu no longer affect the invoice, the preview or your line items until
  you click Save, and Cancel really discards them. Saving a new country
  still updates the VAT rate of your line items.
- **XML downloads are checked like PDF exports.** If something required is
  missing, the checklist opens and takes you to the field instead of
  showing an error message.
- **Clearer validation.** An unknown country is named in the checklist and
  takes you to the field. The checklist now says "These stop the export"
  whenever it lists something that does.
- **Statistics match your invoices to the cent.** Net and VAT are taken
  from each invoice as it was created, and older invoices without line
  items now count towards the net total everywhere.
- **Past invoices you add by hand** keep their net and VAT split and no
  longer get an invented line item. Loading one from history leaves the
  items empty.
- **Fewer near-empty last pages.** Page breaks in all three layouts are now
  measured instead of estimated, so the totals block only moves to its own
  page when it really doesn't fit, and long descriptions with large prices
  are never cut off at the bottom.

### Fixed

- **Loading an invoice from history** now also highlights its layout in the
  layout selector.
- **First-run setup with a country other than Germany** now sets that
  country's VAT rate on the first line item.
- **Update notes in the desktop app** show wrapped list items correctly.

## [2.1.0] - 2026-11-30

### Changed

- **Everything responds the moment you press it.** Buttons, chips and
  segmented controls dip slightly while held, and menu rows and tabs dim, so
  a click is acknowledged before you let go.
- **Menus and popovers open from where you clicked.** The ⋯ menu, the seller
  menu, the validation checklist and the field tips grow out of their button
  and shrink back into it. You can close or reopen them mid-animation.
- **Smoother dialogs.** Statistics, history, help, backup and the other
  dialogs rise in and settle back out the same way, and the app behind them
  steps back slightly. Pressing Esc while a dialog is still opening closes it
  at once.
- **Tabs slide.** The underline glides to the new tab, and the content comes
  in from the side the tab is on, also with the 1/2/3 keys.
- **Notifications stack cleanly.** New messages push the others down
  smoothly and leave the way they came in.
- **The action bar floats.** The form scrolls underneath the bar at the
  bottom, which turns frosted, and a soft shade replaces the hard line when
  there is more to scroll.
- **Light and dark mode cross-fade** instead of flashing.
- **Text follows your browser's font size setting**, and headings are set
  more tightly.
- **Desktop app: the preview divider gives at its limits.** Dragging past
  the narrowest or widest preview now meets resistance and springs back,
  instead of stopping dead. The arrow keys spring too.
- **Respects your system settings.** With *Reduce motion* on, all of the
  above becomes short fades with no sliding, scaling or bounce. With
  *Increase contrast* or *Reduce transparency*, the frosted surfaces turn
  solid, and borders and faint text get stronger.

## [2.0.12] - 2026-11-04

### Changed

- **Statistics totals include your previous year references.** Monthly values
  you entered manually now count towards the Overview totals and chart for any
  period covering those months, except the rolling 30 days. For a month with
  real invoices in that currency, the reference is ignored. The block header
  shows how much of the total comes from references. VAT, the average per
  invoice, the Quarters tab and CSV exports still use real invoices only.
- **Buyer details follow the selected period.** Totals, dates, the invoice list
  and the CSV export now match the period, and the period selector stays
  visible so you can change it there.

## [2.0.11] - 2026-11-03

### Added

- **Resizable preview in the desktop app.** Drag the line between the form
  and the PDF preview to make the preview wider or narrower, up to half the
  window. The arrow keys move it too when it has focus. The width is
  remembered and included in backups.

### Fixed

- **Desktop app: no more dark border.** The UI now fills the window instead
  of floating as a card inside a dark margin.
- **Narrow windows no longer cut off the app.** Below about 1160px the left
  side was clipped and couldn't be scrolled to. The preview now shrinks to
  make room, and the PDF refits to the new width.
- **Header buttons no longer overlap the preview.** They move to their own
  row when there isn't room next to the title.

## [2.0.10] - 2026-10-27

### Added

- **Desktop app for macOS (Apple Silicon).** The invoice generator now also
  ships as a native app (`Invoice-Generator_2.0.10_aarch64.dmg`), built with
  Tauri around the same single-file bundle. PDFs, XML, CSV exports and
  backups are saved through the native macOS save dialog; cancelling the
  dialog no longer counts the invoice number or writes a history entry.
- **Self-updating.** The app checks this repository's GitHub Releases on
  launch and via menu → Check for updates…, shows the release notes, and
  installs signature-verified updates before restarting itself. This is
  the app's only network request; the browser version still makes none.
- **Import a backup from the setup screen.** First-run setup now offers
  "Import a backup…", so moving from the browser version (whose data the
  app can't see) to the app is one step. If nothing usable is restored,
  setup comes back.

### Changed

- The app isn't notarized: on first launch, right-click it → Open once.
  The browser HTML is unchanged in how it is used.

## [2.0.9] - 2026-10-23

### Fixed

- **Typewriter layout: notes no longer stretch short lines.** The payment
  note and the note below the totals are justified, but line breaks were
  flattened before justifying, so only the very last row of the whole
  block stayed left-aligned. A one-line paragraph followed by another
  paragraph, and the last row of every paragraph but the final one, were
  spread across the full width. Justification now runs per paragraph: a
  paragraph that fits on one row stays left-aligned, and a wrapped
  paragraph is justified on every row except its last.

## [2.0.8] - 2026-09-30

### Fixed

- **The "Exportiert" status pill was invisible on most history rows.** It
  sits inside the buyer cell, which truncates with
  `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` — and
  the nowrap applied to the whole cell, so the pill was laid out inline
  after the full, un-wrapped buyer name. Any name wider than the ~168px
  column pushed the pill past the right edge, where overflow clipping
  erased it; measured 431px outside the cell for a 60-character company
  name. Nothing hinted at it either, since the clipped content was the
  pill rather than the text.

  This read as a status bug — exported invoices showing no tag while
  manually backfilled ones kept theirs — but it was purely name length:
  the short names in hand-typed entries left room, real client names did
  not. The buyer cell is now a flex row, so truncation is scoped to the
  name and the pill keeps its intrinsic width. Draft rows with long names
  were losing their pill the same way.

### Changed

- **The customer database lists alphabetically.** Both the buyer profile
  picker and the "existing customer" select in the past-invoice modal now
  sort by name, case-insensitively and umlaut-folded, so Ökotech sorts
  with O rather than after Z, and "Kunde 2" precedes "Kunde 10". The
  stored array keeps its insertion order — the recent-customer chips take
  the last four entries, so that order is their recency signal — and each
  option carries its original index, leaving selection, update and delete
  untouched.

## [2.0.7] - 2026-09-16

### Changed

- **Form fields mark focus with a border-colour change again**, not a
  ring. The 2px outline added in 2.0.5 sat on top of the existing border
  change and, on a form built almost entirely from underline inputs,
  read as a heavy box around whatever field you were in. Reverted on
  purpose, with the trade-off understood — a colour-only indicator is
  the weaker reading of WCAG 2.4.7.

  The dark-mode colour fix from 2.0.5 stays: the focused border still
  uses the lifted accent, so it remains clearly visible where the
  original value measured 2.21:1. Buttons, the skip link, the history
  autosave switch and the two drop zones keep their rings, having no
  border to change instead.

## [2.0.6] - 2026-09-16

The rest of the accessibility review: the help modal speaks German and
French, and the keyboard reaches everything.

### Added

- **The help modal is translated.** All eight topics — getting started,
  profiles, numbering, tax modes, PDF/A-3 & Factur-X, filename patterns,
  history & statistics, shortcuts — now exist in German and French as
  well as English. The sidebar search matches whichever language is
  active. This was the last untranslated English in the interface, in a
  tool built around German e-invoicing obligations.
- **Arrow-key navigation on the tabs.** ← / → move between Buyer, Items
  and Invoice info, with Home and End jumping to the ends. The tablist
  is now a single tab stop instead of three, so Tab from it lands in the
  panel rather than on the next tab.
- **A skip link** past the header controls, straight to the form, and
  the invoice card is a `<main>` landmark. Neither existed before.
- **The invoice total is announced to screen readers** once the typing
  settles, and only when it actually changed — the figures recompute on
  every keystroke, which is far too noisy to announce directly.

### Changed

- **The PDF drop zone in "Embed XML" is keyboard-operable.** It was a
  plain div with a click handler, so there was no way to reach the file
  picker without a mouse. It takes a tab stop, a name, and Enter/Space
  now. Both drop zones also gained focus rings; the backup one wraps an
  invisible file input that could take focus with nothing to show.
- **The tabs expose their panels properly**, with `aria-controls` and
  `aria-labelledby` wired both ways.

### Fixed

- **Interactive targets below the 24×24 px minimum.** The tooltip
  buttons were 14×14, the modal close buttons 26×18, the text-preset
  delete roughly 20×16 and the line-item remove 20×20. The tooltip keeps
  its small dot — it belongs beside its label — but its clickable area is
  padded out invisibly. The quantity steppers stay smaller by necessity,
  since two stacked 24 px buttons are taller than the row; they meet the
  rule's equivalent-control exception, the quantity being a text field
  you can type into with ↑/↓ stepping it.

## [2.0.5] - 2026-09-16

Accessibility pass, and the export now reports every problem at once.

### Added

- **A confirmation on "New invoice."** It discards the buyer, every line
  item and the free-text fields with nothing to undo it, so it now arms
  the same inline yes/no that Delete customer and Clear history use. Esc
  cancels, and a form that is already pristine skips the prompt.
- **Jump-to-field from the validation checklist.** Every problem that
  names a field is clickable and takes you there — switching tabs, or
  opening the seller dropdown into edit mode, as needed.

### Changed

- **"Create PDF" pre-flights the same checklist the Validate button
  shows.** It used to stop at whatever `buildXML()` threw on first and
  report it as one auto-dismissing toast, which could name a field on
  another tab or inside the closed seller dropdown. It now lists every
  blocking problem at once and puts the cursor in the first one.
  Advisory items — a recommended VAT ID, a malformed IBAN — are shown
  but never block. One source of truth feeds both paths, so the
  checklist and the export can no longer disagree.
- **Modals behave like dialogs.** They declare `role="dialog"`, take
  focus when they open, keep Tab inside them, mark the page behind
  `inert`, and hand focus back to whatever opened them. Nested cases
  (statistics into YoY backfill, history into add-past-invoice) stack
  correctly.
- **Line-item fields have real labels.** On narrow screens, where the
  column header row is hidden, each field now shows its own caption
  instead of leaving three unlabelled numbers.
- **A failed preview render says so** instead of leaving the previous
  PDF on screen looking current.

### Fixed

- **Dark-mode contrast.** The accent colour was never overridden for
  dark mode and measured 2.21:1 against the card — below AA for link
  text and below the 3:1 a focus indicator needs, which made the
  keyboard focus ring effectively invisible. It could not simply be
  lightened, because the same value fills buttons that carry white text,
  so it is split: one token for fills, one for text, borders and rings.
  Link hover had the same bug at roughly 1.6:1.
- **Muted text failed AA in both themes** at 4.28:1 light and 3.94:1
  dark. It is used for placeholders, small print and inactive tab
  labels. Warning and success text in light mode failed too.
- **Form fields showed focus only as a border-colour change**, with the
  outline suppressed. They get a real focus ring now, as does the
  history autosave switch, whose checkbox is invisible by design.
- **Screen readers announced invalid fields without the reason.** The
  inline error message was rendered but never linked to its field with
  `aria-describedby`.
- **11 interface labels only screen readers see were hardcoded English**
  and ignored the language switch — every modal's close button among
  them.

## [2.0.4] - 2026-09-16

Buyer contact details, and two item-entry conveniences.

### Added

- **Optional buyer email and phone.** New fields below country and VAT
  ID in the Buyer tab. They are saved with the customer profile, come
  back with a history reload, print in the buyer address block of the
  Modern and Typewriter layouts, and travel in the XML as the buyer
  contact group — `ram:DefinedTradeContact` on `BuyerTradeParty` with
  BT-57 (phone) and BT-58 (email), mirroring the seller block. DIN 5008
  leaves them off the page on purpose: its recipient block doubles as
  the Form B envelope address field and stays strictly postal.

### Changed

- **Enter adds a line item from the description and unit price fields**,
  not just from the VAT select. It inserts a row below and jumps to its
  description. Quantity keeps Enter free, since ↑/↓ step there.
- **The buyer's optional second name line moved out of the "More"
  section** to directly under company / name line 1 — where the seller
  form already had it — and is marked with an "optional" placeholder.

### Fixed

- **⌘/Ctrl + Enter inside a line item** now only creates the PDF. It
  also inserted a new row, because the Enter handler didn't check for
  modifier keys.

## [2.0.3] - 2026-09-14

Code-review follow-up to 2.0.2.

### Fixed

- **Quantity and unit price are now held at two decimals.** The XML
  writes `BilledQuantity` and `ChargeAmount` with two decimals while
  `LineTotalAmount` was computed from the unrounded value, so a quantity
  like `1.555` at `10.00` emitted 1.56 x 10.00 against a line total of
  15.55 — EN 16931's line cross-check (BT-129 x BT-146) rejects that.
  The PDF showed the same mismatch, printing a 2-decimal quantity beside
  a total derived from the full value. Every path that puts a number
  into a line item (typing, stepping, history clone, backup import)
  rounds to two decimals now, so the form, the PDF and the XML always
  agree. Pre-existing, but reachable by hand since 2.0.2 made decimal
  quantities a feature.
- **Quantity and price fields escape their value** when a row is
  rendered. A hand-edited or corrupted backup carrying a string
  quantity could otherwise break out of the `value` attribute.
- **Quantity value is centered under its column header again** — the
  arrow gutter is mirrored on the left instead of pushing the number
  6.5px off-center, and the column widened by 12px to pay for it.
- **Quantity stepper arrows now appear on focus only**, not on hover. A
  click aimed at the right end of the number, to place the caret, could
  land on an arrow and step the value instead. They are also larger on
  touch devices, where there is no cursor to aim with.

### Changed

- **The small-business footnote preset says which country it applies
  to.** It cites §19 UStG — German law — but the label left that
  implicit, and the French one ("Franchise en base") read as the French
  regime. Now "Kleinunternehmer §19 UStG (deutsche Rechnungen)" /
  "Small business §19 UStG (German invoices)" / "Micro-entreprise §19
  UStG (factures allemandes)". Existing installs are relabelled on
  load, in the language the preset was seeded in, and only when the
  name is still verbatim what the tool shipped — a preset you renamed
  yourself is left alone. The footnote text itself is unchanged.

## [2.0.2] - 2026-09-14

Follow-up to the 2.0.1 item-entry fixes: whole-number stepping no longer
costs you fractional quantities.

### Fixed

- **Item quantity accepts decimals again.** Stepping by whole numbers in
  2.0.1 was done with `step="1"` on a `type=number` input, which also
  made half steps like `1.5` invalid. The field is now a text input (the
  same treatment the unit price got in 2.0.1), so any decimal can be
  typed and both `,` and `.` work as the decimal separator.
- **Quantity stepper arrows.** A text input has no native spinner, so
  the up/down arrows are now drawn by the app: they appear on hover or
  focus at the right edge of the quantity field and step in whole units,
  snapping a fractional value to the next whole one (`1.5` up → `2`,
  down → `1`), never below zero. The keyboard ↑/↓ arrows do the same.

## [2.0.1] - 2026-09-01

Small UX fixes on top of the 2.0.0 redesign: a way to start a fresh
invoice mid-session, a layout fix for narrow/split-screen windows, and
two item-entry papercuts.

### Added

- **"New invoice" button** in the header. Clears buyer, items, and the
  invoice-specific fields (project/category/note/dates) while leaving
  the seller profile and boilerplate texts untouched, and advances the
  invoice number — repeated clicks in the same session keep advancing
  even before a PDF is actually generated.

### Fixed

- **Split-screen / narrow windows.** The app card kept a 1100px
  `min-width` left over from the two-column layout even after the
  preview pane hides below 1024px, forcing horizontal scrolling on
  half-width windows. The card now shrinks to fit once the preview is
  hidden.
- **Item quantity** now steps by whole numbers (was 0.01) — more useful
  for invoice line counts.
- **Item unit price** accepts a comma as the decimal separator. It was
  a `type=number` input, which silently rejects whichever decimal
  separator the browser's locale doesn't expect.
- **Stats chart tooltip** no longer drifts off-screen for bars near the
  left edge — a leftover CSS `transform` was double-counting the
  centering the tooltip's own positioning logic already did.
- Reworded the overflow menu's onboarding entry from "Preview
  first-run setup" to "Rerun setup" (de/en/fr) — it opens the live
  setup wizard, not a read-only view; finishing it does overwrite the
  seller profile.

## [2.0.0] - 2026-07-09

Rebuild of the whole UI per the "1a" design handoff, keeping the PDF/A-3
+ Factur-X generation pipeline untouched underneath.

### Added

- **Two-column card layout**: form column (header row, seller identity
  chip, Buyer/Items/Invoice-info tabs, sticky action bar) next to the
  live PDF preview column.
- **Seller identity chip** with a read/edit dropdown, replacing the old
  always-visible seller fields; first run is now a two-step onboarding
  modal (profile, then invoice-number pattern).
- **Buyer tab**: recent-customer chips (last 4), save/update label,
  confirm-arm delete.
- **Items tab**: per-line VAT select, line totals, per-rate net rows,
  an empty state, and an amber tax-mode note.
- **Invoice info tab**: due-date chips (issue date + N days), a
  delivery-period toggle, a three-block text-preset system
  (`erechnung:textpresets:v1`, with legacy footnotes migrated in),
  a layout segmented control, and an auto-saving filename pattern.
- **Modals**: history (auto-save switch, entry count, reload/delete
  with inline confirm), a two-pane searchable help browser, a backup
  modal with staged import confirmation (format bumped to v7: adds
  `text_presets`, `due_days`), and a validate-checklist popover.
- **Global keyboard shortcuts** (Esc, ⌘/Ctrl+Enter, ⌘/Ctrl+D, 1/2/3, ?).
- IBM Plex Mono is now the UI font, injected at runtime from the
  existing embedded WOFF data; new oklch-based theme tokens with a
  wired Light/Dark/Auto toggle.
- Full-viewport fluid sizing (100vh shell, 1100–2000px card), full-width
  tabs, 4-chip recent customers, and `scrollbar-gutter: stable` so tab
  switches don't nudge the layout sideways.

### Internal

- Seller-collapse feature and `erechnung:seller_collapsed:v1` removed;
  v6 backups importing that flag now just ignore it.
- Reload from history no longer offers the prototype's "Clone" (data
  integrity — history feeds statistics); due dates are chip-driven only,
  `r_due` is now a hidden input always derived from issue date + due
  days.

## [1.9.0] - 2026-07-05

Buyer name line 2 and alpha-3 country input on the form side, plus a
round of code-review fixes — most importantly, multi-page rendering
works again in all three layouts.

### Added

- **Buyer name line 2 (optional).** Prints below the buyer name in all
  three layouts and is emitted as BT-45 (`TradingBusinessName`) inside
  `SpecifiedLegalOrganization` in the XML. Covered by buyer profiles,
  history snapshots, and the name-autofill emptiness check.
- **ISO 3166-1 alpha-3 country input.** DEU/FRA/USA etc. are accepted
  in the country fields and collapsed to alpha-2 on blur;
  `normalizeCountry` and the default-VAT lookup understand alpha-3
  directly. More country names for invoice rendering (all EU plus
  common non-EU).
- **+90 days due-date chip.**
- Backup format v6: `preview_enabled` and `seller_collapsed` are now
  exported and imported.
- XML validator warns when an out-of-scope (O) invoice carries seller
  or buyer VAT IDs (BR-O rules).

### Fixed

- **Multi-page rendering.** `makeDrawKit` never exposed `newPage()`, so
  any invoice whose items overflowed page 1 crashed during generation
  in all three layouts (broken since v1.5.0). Also added the missing
  `pdf_page_of` / `pdf_continued` strings in de/en/fr so page footers
  and continuation headers render translated instead of as raw keys.
- **Clone from history.** Invoice language, font and layout are now
  persisted when cloning, so the generated PDF/XML matches what the
  dropdowns show instead of silently using the previous settings; the
  snapshot's currency is restored too.
- **EN 16931 conformance for edge tax modes.** Zero-rated (Z) no longer
  emits an exemption reason (BR-Z-10); out-of-scope (O) no longer emits
  a VAT rate at line or breakdown level (BR-O-5).
- Local-time "today" defaults (invoice date, past-invoice date, due
  chips) — previously UTC, which was yesterday shortly after midnight
  in UTC+ timezones.
- Deleting a buyer left the picker on a stale index; a follow-up "save
  as customer" could overwrite the wrong profile.
- Embed-XML path now saves with the same PDF options as the generate
  path (`useObjectStreams: false`).
- `{counter:N}` patterns keep matching after the counter outgrows its
  pad width — previously the counter froze at the N-digit maximum.
- Past-invoice modal referenced a nonexistent i18n key
  (`past_modal_intro`) and displayed the raw key text.

### Internal

- Stats overview translates only its own subtree instead of the whole
  document; VAT inline validation understands alpha-3 country codes;
  stale comments corrected in `main.js` and `CLAUDE.md`; README and
  bundled help document the new fields and chips.

## [1.8.0] - 2026-05-14

Adds a live side-by-side preview of the rendered invoice on desktop
viewports. No changes to the XML/PDF export pipeline; the preview reuses
the existing layout renderers and only skips the expensive Factur-X
post-processing that the real export still runs.

### Added

- **Live PDF preview pane.** On viewports >= 1024 px the form sits next
  to a sticky preview pane that re-renders 300 ms after the last form
  change. Reuses `generateInvoicePDF()` and produces a raw blob (no
  XML embedding, no PDF/A-3 output intent, no XMP, no deterministic
  trailer ID) so re-renders cost milliseconds rather than the full
  export tail. The browser's PDF viewer is forced into fit-to-page
  via the `#view=Fit` URL fragment.
- **Top-bar toggle** with eye-on/eye-off SVG, persisted under
  `erechnung:preview_enabled:v1`. Default on for first-time users on
  wide screens; hidden entirely on viewports < 1024 px so it doesn't
  clutter mobile.
- **Hover-pause** on the preview pane: re-renders are deferred while
  the cursor is over the pane so the user can scroll the embedded PDF
  without it reloading underneath. Pending changes flush on
  mouseleave, with debounce, in-flight, and pending-render guards
  preventing overlap and the toggle-during-render race.
- **Two width tiers** for the preview column so a single-page A4
  renders without inner scrolling: 1024-1399 px gets a compact
  `minmax(280, 380)` column, >= 1400 px a roomy `minmax(380, 560)`
  column. iframe aspect ratio is 1 / 1.5 to leave room for the
  embedded viewer's toolbar. The sticky action bar's inner grid
  mirrors the same tiers so its buttons stay aligned to the form
  column.

### Internal

- New `generatePreviewPDFBytes()` wraps `generateInvoicePDF().save()`.
  No new dependencies; the existing `_fontDataCache` means the
  WOFF -> SFNT decode runs once per font and subsequent renders are
  pure layout work.
- Programmatic value setters (`applyBuyer`, `applySellerStammdaten`,
  `renderItems`) trigger `schedulePreviewRender()` explicitly since
  setting `input.value` from script does not fire input/change.
- `applyTranslations` already gained `data-i18n-aria-label` in 1.7.0;
  the new preview toggle reuses that hook.

### Notes

- Scroll position inside the embedded PDF viewer is not preserved
  across re-renders. The hover-pause keeps this from being annoying
  in practice. A pixel-perfect scroll-preserved preview would
  require pdf.js (~2 MB) which conflicts with the single-file build
  target.


## [1.7.0] - 2026-05-13

UX sweep across the whole app. Sharpens the first-run experience, makes
the history modal a real working surface, and pulls visual decisions onto
a small set of design tokens (spacing, type, status colour). Functional
behaviour is unchanged: the XML/PDF pipeline, storage schema, and EN 16931
conformance carry over from 1.6.0.

### Added

- **Buyer-name memory.** The customer-name input is backed by a datalist
  that pulls unique names from history (most recent first, capped at 20).
  Picking a name autofills the rest of the address block when those
  fields are empty; never overwrites manual entry.
- **One-click "Duplicate last invoice"** icon in the top bar. Clones the
  newest history entry, refreshes the date, auto-assigns the next number.
  Hidden when history is empty.
- **Reusable toast system** (top-right, stacked, capped at four) replaces
  the bottom status bar. Durations follow kind: ok 2s, default 2.5s,
  err 5s. ARIA role tracks severity.
- **First-run setup card** prompts the seller stammdaten the very first
  time the app is opened with empty storage. Includes a "Start with demo
  data" secondary action that loads a realistic DE → FR reverse-charge
  example without persisting anything.
- **Second first-run card for the invoice-number scheme.** Appears once
  the seller is configured if neither pattern nor counter has been
  written. Live preview, start-value input, "use default" escape hatch.
- **Inline-confirm delete on line items.** First click on × turns the
  button into "delete?"; Esc, click-away, or 3 s timeout reverts. Same
  pattern applied to the history list.
- **Enter on the VAT field** of a line item inserts a new row right
  after the current one and focuses its description.
- **Inline, non-blocking field validation.** IBAN (mod-97 checksum),
  VAT ID (strict DE/FR patterns, generic fallback for other countries),
  and soft date checks (invoice date far in future, due before invoice
  date, delivery end before delivery start). Red underline plus a hint
  span; XML / PDF generation never blocked.
- **History search + period filter.** Full-text across number, buyer,
  formatted total, project, and category, combined with the same period
  filter the stats modal uses (YTD, last 12, last 6, last 3, last 30 d,
  last year, all).
- **History list redesign.** The old `<select>` is gone. The modal now
  shows a scrollable list (max 50 vh) with per-row Clone and inline-
  confirm Delete. Modal widened to 1000 px to match the form so long
  buyer names and invoice numbers no longer wrap.
- **Status pills** in each history row: Entwurf (neutral) for manually
  entered past invoices, Exportiert (blue) for everything generated
  through the tool. Schema keeps `snap.status` free-form for a future
  "paid" stage.
- **Structured empty states** with a title, body, and CTA: empty
  history (close modal + start filling the form), no filter match
  (reset filters), fresh form on the main page (offers "duplicate last
  invoice" when history exists). The fresh-form hint hides as soon as
  the user types in the only line item.
- **Three field tooltips** on Leistungsdatum, Steuerart, and IBAN.
  Shared popover, Esc-first in the global key handler, click-outside
  dismiss, keyboard accessible.
- **Reverse-charge auto-text.** Picking a footnote preset whose text
  looks like a reverse-charge note (heuristic on "reverse charge" /
  "autoliquidation" / "steuerschuldnerschaft") prepends the Art. 196
  legal sentence in the active invoice language, unless the citation
  is already present, in which case nothing changes.
- **Collapsible "Was ist ZUGFeRD / Factur-X?" info block** above the
  footer with a short explanation and a link to the FNFE-MPE spec.

### Changed

- **Spacing tokens** consolidated to `--space-1`..`--space-6` (4 / 8 /
  12 / 16 / 24 / 32). The legacy `--gap-*` tokens were removed and all
  29 usages remapped; on-scale hardcoded paddings, margins, and gaps
  also migrated. The deliberate 40 px section margin was pulled to 32
  to stay on the 8 px grid.
- **Type scale** normalized to `--text-sm` (12), `--text-base` (14),
  `--text-lg` (18). H1 keeps its `clamp(28, 4vw, 42)`; the grand-total
  amount keeps 22 px / 600 by request. All other font sizes and 600
  weights are unified.
- **Dark mode contrast.** `--ink-faint` bumped so 12 px helper text
  clears AA in both modes. Quartals-table body dividers switched to
  the subtler `--rule`. Stats-chart month labels lifted from opacity
  0.55 to 0.8 so they stay readable on dark.
- **Invoice-number suggestion chip** keeps working as before; the
  number-scheme card never overrides an existing pattern or counter,
  so users with an established workflow see no change.

### Internal

- `flash()` renamed to `toast()`; 62 call sites updated. Errors keep
  longer dwell time so they're actually readable.
- `cloneFromHistory()` and `deleteHistoryEntry()` now take an explicit
  index argument; the old picker-based callers are gone.
- `recordHistoryEntry(mode)` accepts a snapshot status, with `'draft'`
  reserved for past-invoice manual entries.
- `applyTranslations` also processes `data-i18n-aria-label`.


## [1.6.0] - 2026-05-12

Code-review sweep across the whole codebase. Tightens EN 16931 / PDF/A-3
compliance in places where strict validators disagreed with the previous
output, makes the storage layer surface failures instead of swallowing
them, and fixes a clutch of locale + timezone bugs that affected users
outside the original DE-seller / FR-buyer happy path. Backup format
bumped to v5 (forward-compatible — older backups still import).

### Added

- **Backup now covers history, history-toggle, number pattern, UI
  language, invoice language, and theme.** Previously `export → clear
  localStorage → import` silently lost every past invoice. Older
  backups missing the new fields still import — the missing sections
  leave existing values untouched.
- **Backup import validates every section against its expected
  shape.** Malformed entries are filtered or skipped with a console
  breadcrumb instead of corrupting state. Arrays (buyers, footnotes,
  history) are filtered entry-by-entry, so a single bad row never
  loses the rest.
- **IBAN validation in the XML validator.** When the seller IBAN is
  set but malformed (length out of range, bad checksum, non-alpha
  characters), the validator flags it with the BT-84 reference.
  Leaving the IBAN blank is still fine — the XML then emits
  payment-means type 1 instead of SEPA.
- **Localized PDF metadata.** The Title, Subject, Producer, and
  Creator fields in the PDF Info dictionary now follow the invoice
  language. PDF viewers show "Invoice 2026-00357" for EN users,
  "Facture …" for FR, "Rechnung …" for DE.
- **Full Dublin Core / XMP basic schema in the XMP packet.**
  `dc:title`, `dc:creator`, `xmp:CreateDate`, `xmp:ModifyDate`, and
  `pdf:Producer` are now emitted in addition to the Factur-X extension
  schema, so strict verapdf PDF/A-3 modes that look for these fields
  in XMP (not just in the legacy Info dictionary) accept the output.
- **Localized XML validator output.** Previously the checklist
  messages (`Rechnungsnummer fehlt`, `Verkäufer-Land fehlt`, etc.)
  were hardcoded German and confused EN/FR users running validation.
  All twelve messages plus the parser-error prefix now route through
  `t()` with explicit BT-number references (BT-1, BT-2, BT-27, …).
- **Reusable storage-key migration helper.** A small synchronous shim
  centralizes the `:v1 → :v2` pattern so future schema bumps follow a
  documented path instead of orphaning user data.

### Changed

- **Tax-per-category amount follows EN 16931 BR-CO-17.** The XML now
  emits `round(basis × rate / 100)` per VAT group instead of the
  per-line accumulation it used before. On most invoices the result
  is identical; on edge cases with sub-cent line prices the category
  tax may shift by one cent (the spec-mandated value).
- **On-screen totals are now self-consistent with line totals.**
  `calcTotals` rounds per line and accumulates, matching the per-line
  rounding the XML already used. Previously a three-line invoice of
  10.005 × 1 @ 19 % would show net = 30.02 in the UI but the per-line
  display would sum to 30.03; now both read 30.03.
- **Reverse charge requires a Seller and Buyer VAT ID.** SIRET (or
  any non-VAT legal-registration ID) is no longer accepted as a
  substitute. Per BR-AE-02 / BR-AE-04, only a VAT identifier
  (optionally a tax representative VAT ID) qualifies on the seller
  side, and a Buyer VAT ID is required outright. The validator
  message now states this explicitly with BT-31 / BT-48 references.
  Users currently relying on the SIRET fallback need to add a VAT ID
  before generating AE-mode invoices.
- **Storage keys `erechnung:lang`, `erechnung:invoice_lang`,
  `erechnung:theme` renamed to include the `:v1` suffix** used by
  every other key in the app. Migration runs once on first load and
  is transparent — existing language and theme preferences carry over.
- **Backup format version bumped to v5** to reflect the new fields.
  v4 and older backups still import; the new fields stay at their
  defaults when absent.
- **XML validator detects parser errors across all browsers.**
  Switched from `querySelector('parsererror')` to
  `getElementsByTagName('parsererror')[0]` so Firefox's
  namespace-prefixed parser error node is no longer missed.
- **Invoice-number counter only advances on pattern conformance.**
  Previously the counter was set from the rightmost numeric run in
  the typed number, so an invoice numbered `INV-2026-00042-V2` reset
  the counter to 2. The counter now updates only when the typed
  number structurally matches the saved pattern.
- **YoY backfill input accepts both German and English number
  formats.** Inputs like `1.234,56`, `1,234.56`, `1234,56`,
  `1234.56`, and bare integers all parse correctly. Previously
  thousand-separated values silently truncated to the integer before
  the first separator.
- **Markdown links in the help modal reject unsafe URL schemes.**
  `javascript:`, `data:`, `vbscript:`, `file:`, and friends collapse
  to `#`; `http(s):`, `mailto:`, `tel:`, anchors, and relative paths
  pass through. Today the only markdown source is the bundled README
  — this is prophylactic against any future code path that flows
  user-controlled markdown to the renderer.
- **Error toasts auto-hide after 7 seconds.** Previously errors
  stayed in the status bar until silently replaced by the next
  success flash, which was indistinguishable from the error never
  having occurred.

### Fixed

- **Embed-XML modal: success path threw, history was never
  recorded.** Clicking "Generate PDF" in the embed flow downloaded
  the PDF correctly but a `ReferenceError` on a non-existent
  `saveHistorySnapshot()` call landed in the catch block, flashing a
  failure message and dropping the would-be history entry.
- **Statistics and YoY no longer bucket invoices by UTC midnight.**
  `new Date('2025-01-01')` parsed as UTC midnight while
  `.getFullYear()/.getMonth()/.getDate()` returned local components,
  so users in negative UTC offsets (Americas) saw New Year's Day
  invoices bucketed into the previous year. All 23 affected call
  sites now share a `parseInvoiceDate(iso)` helper that constructs
  the Date at local midnight. Fixes quarterly tax breakdowns, monthly
  chart bars, YoY backfill matching, the period filters, and the
  picker date display.
- **`<LineTotalAmount>` header and `<BasisAmount>` totals now agree.**
  On invoices with sub-cent line prices, the header monetary
  summation (rounded once at the end of `calcTotals`) could disagree
  with the sum of `<BasisAmount>` values (each line rounded
  individually). Both now use per-line rounding, which is also what
  per-line `<LineTotalAmount>` already did.
- **Numeric item inputs no longer flicker totals to zero between
  keystrokes.** Switching `parseFloat(value) || 0` for
  `el.valueAsNumber` with a `Number.isFinite` guard means the model
  isn't reset to 0 while the user is mid-edit. A change/blur listener
  commits an empty field as 0 so cleared inputs don't carry the
  previous value into the next PDF.
- **Duplicate i18n keys cleaned up.** Each of the three language
  dictionaries declared `th_desc`/`th_qty`/`th_price` and eight
  `past_*` keys twice, with the second occurrence silently
  overriding the first. Editing the dead first occurrence had no
  effect — that landmine is gone.
- **localStorage failures surface to the user.** Persisting history,
  YoY data, or the history-enabled flag now flashes
  `msg_save_failed` when storage refuses the write (typically
  `QuotaExceededError`). Read failures (corrupted JSON entries) leave
  a `console.warn` breadcrumb so the lost data is discoverable in
  devtools.
- **Help modal markdown links carry a sane allowlist.** See above
  under Changed.

### Internal

- 11 new helpers extracted from inline code (`parseInvoiceDate`,
  `parseMoneyInput`, `isPlainObject`, `isFiniteNum`, `isValidIBAN`,
  `migrateLocalStorageKey`, `sanitizeBackupPayload`,
  `patternToCounterRegex`, `isSafeHref`, `xmpEsc`, `isoDate`).
- `applyTranslations(root?)` accepts an optional scope so stats
  re-renders no longer walk the whole document.
- Duplicate `saveNumberPattern` click handler removed; the redundant
  `setTimeout(updateSuggestNumberChipPreview, 50)` was a no-op since
  the primary handler already calls the preview update inline.
- Dead `STATS_PERIODS` constant and empty
  `persistCurrentBoilerplateInMemory` function removed.
- Currency-symbol map consolidated to a single source
  (`currencySymbol()`) instead of an inline duplicate in
  `buildInvoiceContext`.

## [1.5.3] - 2026-05-07

Adds a Last-year period filter in the statistics view, year-over-year
overlay bars in the monthly chart, calendar-year chart alignment for
"This year" and "Last year", and justified body text in the Typewriter
PDF layout. No backup-format change.

### Added

- **Last-year period filter** in the statistics view. Surfaces the
  full previous calendar year (Jan 1 to Dec 31) and works as a
  comparison anchor for the YoY toggle, which then compares against
  the year before that. New entry at the end of the period dropdown
  since it is a comparative special case rather than part of the
  longest-to-shortest main sequence.
- **Year-over-year overlay bars in the monthly chart.** When the YoY
  toggle is on, each month also renders a thin outlined bar for the
  same month one year earlier, sourced from history first then YoY
  backfill. Bars are placed side-by-side at half width, with the
  current period on the left and the previous year on the right.
  Y-axis scale includes both years so the previous-year bars never
  clip. When the YoY toggle is off the chart shows only current-period
  bars regardless of period setting.
- **Justified body text in the Typewriter PDF layout.** Multi-line
  intro, footnote, and payment-note paragraphs now align flush on
  both sides. The last line of each paragraph stays left-aligned so a
  short final word doesn't get spread across the full column width.

### Changed

- **Calendar-year alignment for the chart in "This year" and "Last
  year" periods.** The chart now shows Jan–Dec of the relevant year
  instead of rolling 12 months ending in the current month, matching
  the period-filtered KPIs and the user's mental model of a
  calendar-year overview. Other periods (last 12, last 6, etc.) keep
  the rolling-12 layout.
- **Chart heading reflects the period.** Shows the current year for
  "This year", the previous year for "Last year", and "Last 12 months"
  for everything else. Was previously always "Last 12 months"
  regardless of which period was active.
- **Period dropdown order.** "Last year" sits at the end after "All
  time" so the main longest-to-shortest sequence stays intact above
  it.

### Fixed

- **YoY outline bars in the stats chart now align exactly with their
  filled counterparts.** SVG strokes are drawn centered on the path,
  which made outlined bars visually slightly larger than filled bars
  and sit half a pixel below the chart baseline. The path is now
  inset by stroke-width/2 so the outer edges of the stroke match a
  same-value filled bar's bounds exactly.
