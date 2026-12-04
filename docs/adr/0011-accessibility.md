# 11. Accessibility

- Status: accepted
- Date: 2026-12-01

## Decision

### Focus

- **Fields show focus as a border-colour change only, with no ring.** A 2px outline was tried and deliberately reverted: on the underline inputs that make up most of the form it draws a heavy box around every field you touch. The trade-off is accepted and known. Colour alone is the weaker reading of WCAG 2.4.7, and `--accent-fg` keeps the changed border well clear of its surroundings in both themes. Buttons and other non-field controls keep their rings.
- Where the real control is invisible, the ring goes on what is visible: the switch track for the `opacity:0` checkbox, and the label wrapping the visually-hidden backup file input (`:focus-within`).
- Tab panels have `tabindex` (ARIA tabs pattern, skip-link target) but paint no ring.
- After a line item is deleted, focus moves to the description of the row that took its place (or the new last row), and to "Add line" when none are left, instead of falling back to `<body>`.
- Clicking the remove button explicitly focuses it, because macOS Safari and Firefox don't focus buttons on mouse click. Without that, Esc would reach the previously focused date/number input and trigger its native behaviour instead of resetting the confirmation.

### Modals

- `openModal`/`closeModal` are the only supported way to open or close a modal. They own the ARIA wiring, moving focus in, the Tab trap and restoring focus. Toggling `.open`/`hidden` by hand leaves keyboard users tabbing through the form behind.
- Modals stack (stats → YoY backfill, history → past invoice). Everything below the top one gets `inert` (tab order, accessibility tree and pointer events in one attribute), and so does a modal that is animating out. `#toastHost` lives outside `.app-shell` so an error raised during a modal is still announced.
- The dialog is named from its own heading, and **focus moves to the dialog box itself**, not to a guessed first control. A screen reader announces the dialog, and focus can't land on something invisible such as the `opacity:0` `#historyEnable` checkbox. The dialog box paints no focus ring: opened from the keyboard it got the browser's blue ring around the whole modal, which marked nothing a user can operate. The controls inside keep theirs.
- "Visible focusables" excludes 1×1 clipped helpers (the visually hidden file inputs), which a plain size test would let through.
- Tab wraps inside the dialog explicitly. `inert` already removes the page behind it, and this also stops Tab stepping out into the browser chrome. Closing returns focus to the opener, or, when the opener sat in a menu that has since closed (overflow menu, seller dropdown), to that menu's trigger; focusing a hidden element silently does nothing.

### Tabs

The tab row is a `div role="tablist"`, not `<nav>`: a navigation landmark that isn't navigation is worse than none. It uses a roving tabindex, so the tablist is one Tab stop and Arrow/Home/End move within it. Selection follows focus, which suits tabs because switching costs nothing beyond showing another panel.

### Views and navigation (ADR 18)

- Entering the editor moves focus to the first field of a new document or to the active tab of an opened one; returning to Home moves it to the element that opened the editor, found again by `data-return-key` when a re-render replaced it, else to Home's `<h1>`. Focus never falls back to `<body>`, also not after a row is deleted.
- The skip link follows the view: `#homeView` on Home, `#tabPanels` in the editor. The breadcrumb is a `<nav>` landmark whose current item is the editor's `<h1>` with `aria-current="page"`.
- The outgoing view is `inert` while it animates out, so Tab can't land in something that is fading away.
- Row actions are real buttons. "Open" and "Create invoice" repeat on every row, so they carry `aria-describedby` pointing at the row's number; the ⋯ button has its own label with the number (`aria_est_row_menu`).
- The row menu follows the menu pattern: `role="menu"`, the status entries are `menuitemradio` with `aria-checked`, the trigger has `aria-haspopup="menu"` / `aria-expanded` / `aria-controls`. Opening focuses the checked status (or the first entry), ↑/↓/Home/End move, Esc and Tab close it and return focus to the trigger.
- The Home tiles have no nested buttons: one primary button per tile, stretched over the tile, and the footer actions (duplicate, resume) as separate buttons after it in the tab order ([ADR 18](0018-home-and-navigation.md)).
- The seller chip's accessible name is always the full "name · VAT ID", also while the visible label is shortened to the avatar. Esc and the chip itself close the seller menu, and focus returns to the chip when it was inside the menu.
- An Undo toast is a `role="status"` region with a real button. It stays 8 s instead of 2, and the timer pauses while the pointer is over it or focus is inside (WCAG 2.2.1).

### Labels and announcements

- Every item-row control sits in its own `<label>`. The visible caption is hidden on desktop (the column header names it) and shown on narrow screens, where the header row disappears. A screen-reader-only line number keeps identical columns distinguishable without printing "Line 2" five times.
- Every form control has an accessible name: a `<label for>` where a visible caption exists (note, text blocks, delivery date), otherwise a translated `aria-label` (preset selects, the number-pattern input, the delivery-period end). A `<label>` never wraps a tooltip button, because the button's text would join the field's name and a click on it would focus the field.
- Validation errors set `aria-describedby` to the message. `aria-invalid` alone only announces *that* a field is wrong, not why.
- **Totals are announced on a debounce** (`#totalsAnnounce`, 900 ms), once and only if the total actually changed. The visible totals change on every keystroke, which is far too noisy for a live region. The first value after load is recorded silently so nobody hears "Total 0.00" on page load.
- The PDF drop zone is `role="button"` with hand-wired Enter/Space, because a real `<button>` can't contain its `<div>`s.
- The Validate run moves focus into the checklist so it is read out. The export path doesn't: there, focus goes to the offending field.
- The "Duplicate last invoice" entry in the invoice editor's ⋯ menu dims when there is nothing to duplicate but stays clickable, so a click can explain why. On Home the tile footer "Duplicate last" is hidden instead: it names the invoice it would copy, and with none there is nothing to name.

### Contrast and target size

- `--text-faint` is the lightest step that still clears 4.5:1 on `--bg` (4.90:1). It is used for body text, so the earlier 58 % was an AA failure, not a style choice.
- WCAG 2.5.8 (24×24 targets): the tooltip "?" stays 14 px visually, with a centred pseudo-element padding the hit area. The remove button and the modal close buttons are at least 24×24. The touch quantity arrows can't reach 24×24, because two stacked 24 px buttons are taller than the row. They rely on the criterion's equivalent-control exception: the quantity is a text field you can type into, and ArrowUp/ArrowDown step it. The arrows are `aria-hidden` and out of the tab order for that reason.

### Keyboard shortcuts

Esc always works. ⌘/Ctrl combos work while typing, but **not while a modal is open**: `inert` doesn't stop a programmatic `$('btnPDF').click()`, so ⌘Enter used to export the invoice behind a dialog and use up its number. `isModalOpen()` (modals.js) gates them. Duplicate-last is **⌘D on macOS only** (Ctrl+D is "delete forward" in macOS text fields) and Ctrl+D elsewhere; with unsaved work in the form it arms the same inline "Discard this invoice?" confirmation as New invoice, which opens the ⋯ menu with focus on "Yes". Bare keys (0, e, 1/2/3, ?) work only outside form fields and while no modal is open, so "?" can't stack Help on top of another dialog; 1/2/3 only in the editor (ADR 18). Esc closes the topmost layer first: the tooltip, then the **top of the modal stack** (`topModal()`, through that modal's own close function, so the statistics drill-down steps back before the modal closes), then menus and popovers, and otherwise clears a pending inline confirmation. A fixed modal order used to close a modal underneath the one the user was looking at. The Help → "Keyboard shortcuts" topic must match the `keydown` bindings. Visible key hints (`kbd[data-kbd]`) show ⌘ on macOS and the localised Ctrl/Strg elsewhere, rendered by `shell.js`. ⌘/Ctrl+Z outside text fields runs the Undo of the newest toast that offers one (ADR 18), because the toast sits at the end of the tab order and its timer runs out before keyboard users reach it.
