# 5. Form input behaviour

- Status: accepted
- Date: 2026-12-01

## Decision

### Dates are local, never UTC

- `parseInvoiceDate('YYYY-MM-DD')` parses as **local midnight**. `new Date('YYYY-MM-DD')` parses as UTC, but `getFullYear/getMonth/getDate` return local components, which shifts the day by one in negative UTC offsets. Stats, YoY, history and display formatting all use it. Falsy or unparseable input returns an Invalid Date, as `new Date(iso)` does.
- `todayLocalISO()` is the write-side counterpart. `new Date().toISOString()` is UTC, so in UTC+ zones it returns yesterday between local midnight and the offset. Every "default to today" goes through it.

### Money and decimals

- **Two parsers** in `helpers.js`. Both strip spaces (including NBSP and U+202F) and currency symbols/codes. If both `.` and `,` occur, the **last** one is the decimal separator. A separator that occurs more than once is grouping.
  - `parseMoney()` (unit prices, `parseMoneyInput()` for the YoY backfill): a single separator followed by exactly three digits is grouping (`1.500` → 1500), because money here never has three decimals, **unless the integer part is `0` or empty** (`0,125` → 0.125). Anything else is a decimal.
  - `parseQuantity()`: the same, except a single separator is always a decimal (`1,500` hours → 1.5).
  - Unparseable input returns `NaN`; `parseMoneyInput()` turns that into 0 for the backfill grid.
- Price and quantity inputs, and the amount fields in the past-invoice and YoY backfill modals (total, VAT rate, monthly amounts, read with `parseMoney()`), are `type=text inputmode=decimal`, not `type=number`, so they accept a comma decimal regardless of the browser locale. `type=number` silently rejects whichever separator it doesn't expect, which made typing "12,50" look like it "broke the math".
- During typing, item state only updates from a finite number, so intermediate states (empty, lone minus, trailing dot) don't flicker the totals to 0. On commit (`change`, and before Enter adds a row and re-renders) a cleared field becomes 0 and the text is normalised (`12,50` → `12.5`). Input that can't be parsed **keeps the last committed value** (not whatever an intermediate keystroke parsed to) and marks the field invalid, instead of writing 0; Enter then doesn't add a row.
- **Quantity stepper.** A text field loses the native spinner, so `stepQty()` reimplements it for ArrowUp/ArrowDown and the arrow buttons. A step moves in whole units and snaps a fraction to the next whole number, as `type=number step=1` would, while typing still allows any decimal. The arrows appear only while the field has focus, never on hover alone, because a click aimed at the end of the number to place the caret would otherwise step the value. Their gutter is always reserved, and mirrored on the left, so the number never shifts and stays centred under its column header. Programmatic steps dispatch an `input` event so the value takes the same path as a keystroke.

### Item rows

- Enter in description, unit price or VAT inserts a new row right after the current one and focuses its description. Quantity is excluded on purpose because Up/Down already act there. Cmd/Ctrl+Enter passes through as the global "create PDF" shortcut.

### VAT IDs are normalised where they are stored

`normalizeVatId()` removes all whitespace and upper-cases. It runs on every path that stores a VAT ID (`normalizeSeller()`, which covers the seller form, onboarding and backup import; `collectBuyer()`; buyers restored from a backup), and `buildXML()` applies it again on output. A lower-case `de123456789` used to reach the XML and fail BR-CO-09 while the inline validator, which normalises only for its check, showed the field as valid.

### Country and VAT defaults

- Defaults are deliberately asymmetric: seller country **DE**, buyer country **FR**. The app was first built for a German seller billing French clients, and users elsewhere overwrite both on first use.
- Changing the seller country **overwrites every item's VAT rate** with that country's standard rate (`DEFAULT_VAT_BY_COUNTRY`, fallback 20 %, the most common EU rate). Switching country is an explicit signal, and a per-line rate is cheap to re-edit. This runs when a changed seller country is saved, from the seller edit form or onboarding (`setSeller()`), not while typing. Loading the seller or importing a backup doesn't retune, so persisted items aren't overwritten. The initial empty line item is added only after persisted state has loaded, so it starts with the seller country's rate rather than being patched afterwards.
- The per-line VAT select offers 0/7/19/20/21. A rate outside that list (a history clone, a country default like 5.5 %) gets an extra option, so the select still shows the real value.

### Buyers

- Every saved buyer has a stable `id` (assigned on load, save and backup import, so older data is migrated in place). The picker, the chips and the past-invoice buyer select are keyed by it, never by array position. `state.buyers` stays in insertion order because the recent-customer chips (the last four, newest first) depend on it. The pickers sort by name for display only.

### "New invoice"

It discards the buyer, the line items and the free-text fields, and nothing can undo that, so it first arms an inline confirmation (the same pattern as Delete customer and Clear history). A form that is already pristine skips the prompt, since there is nothing to lose.

### Help markdown

`renderMarkdown()` covers only the subset the help topics use. `isSafeHref()` allows http(s), mailto, tel, anchors and relative paths and rejects every other scheme (`javascript:`, `data:`, …). It first removes control characters and whitespace anywhere in the URL, because browsers drop them while parsing, so `java\tscript:` would otherwise pass the check and still run. The help content is bundled today, so this is a precaution in case user text ever flows in.
