# 9. PDF layouts

- Status: accepted
- Date: 2026-12-01

## Decision

### Shared address and footer helpers

- `formatPartyAddress()` gives Modern and Typewriter one field order: line 1, zip + city, country, [email, phone], VAT, SIRET, [reference]. Empty fields drop out.
- **DIN 5008 uses Form B** and its own address block. The recipient block starts 50 mm from the top, holds at most 9 lines and doubles as the envelope window, so it stays strictly postal. Buyer email and phone print in the other layouts but are deliberately left out here, and so is the centred bank line (DIN 5008 has its own 3-column footer). The **buyer's VAT ID** is printed whenever it is set, on its own line below the subject, outside the window: on a reverse-charge invoice it is a mandatory field (Art. 226 No. 4 of the VAT Directive). It is not in the info block on the right, because that column's 15 mm label width can't hold a "your VAT ID" label, and the value column already reaches the margin with a delivery period.

### Characters the fonts can't draw

The embedded fonts are subsets. Tab, U+202F (narrow no-break space, French number formatting) and U+2009 (thin space) have no glyph, so the draw kit maps them to a plain space in `widthAt`, `wrapText` and `drawText` (`pdfText()` in helpers.js, which also drops the other C0 control characters, as `xmlEsc()` does), and measuring and drawing agree. Every other character the chosen font lacks (ł Ś Ż İ Š č, Cyrillic, …) is a blocking problem that lists them ([ADR 10](0010-validation.md)).

### Wrapping

`wrapText()` breaks at spaces and **hard-breaks a word wider than the column** at the character that would overflow (trivial with monospace), so a long URL in a description no longer runs over quantity and price. Party names and address lines are wrapped to their column too: Modern wraps buyer and seller names to the address column widths, and Typewriter wraps both columns to half the content width (minus a gutter), because its right-aligned seller block otherwise collided with a long buyer line.

### Justified paragraphs

`drawJustifiedLines()` stretches each wrapped line to fill the width by adding equal space between words. Three kinds of line stay left-aligned: the last line of a paragraph (otherwise a final "law)." gets spread across the page), single-word lines, and lines whose words already overflow. This works with monospace fonts because pdf-lib places each word at a fractional x position. `drawJustifiedParagraphs()` justifies paragraph by paragraph (split on hard line breaks), so each paragraph's last line stays left-aligned. It uses the same number of rows as `wrapText()`. Given a `bottom` and a `breakPage()` callback it also flows across pages (used for the terms and conditions): a paragraph that doesn't fit continues on the next page, the line before the break is justified because it isn't the paragraph's last (`justifyLast`), a single line of a longer paragraph is never left alone at the bottom of a page, a one-line paragraph followed directly by text (a heading such as "§ 3 Zahlung") moves to the next page unless two more lines fit under it, and blank lines at the top of a page are dropped. Without `breakPage` it behaves exactly as before.

### Pagination

Item heights are computed up front and grouped into pages, so a page never starts an item it can't finish. Page 1 reserves room for the full header, continuation pages have a mini-header, and the last page must leave room for the closing block (totals, payment note, greeting, signature, footnote). If it can't, a closing-only tail page is added. Zero items still produce one page. An item taller than a whole page is placed anyway rather than split. Page numbers ("X / Y") appear only when there is more than one page.

**Every budget is measured, never estimated.** The draw kit's `measure(fn)` runs drawing code with painting switched off and returns its result, so the budgets come from the same functions that draw the page: the table header plus the table end (`drawTableEnd`), the continuation mini-header, and the whole closing block. Item heights use `descWidthFor(item)`, the same description width the row is drawn with, which depends on that row's formatted price. An invoice therefore gets a tail page only when its closing block really doesn't fit, and measuring and drawing can't disagree.

### Two document types, one renderer per layout

Each layout renders both invoices and estimates ([ADR 17](0017-estimates.md)); `ctx.docType` is `'invoice'` or `'estimate'`. `buildInvoiceContext()` and `buildEstimateContext()` produce the same keys, so a renderer never needs to know where a value came from: `docLabel` ("RECHNUNG" / "KOSTENVORANSCHLAG", also in the continuation mini-header), `partyLabel` (the recipient heading in Modern and Typewriter), `estimateRef`, `usageRights`, `terms`, and for estimates `validUntil`, `optionalItems`, `deposit`, `closing` and `acceptanceBlock` (neutral values on an invoice).

An invoice without `estimateRef`, `usageRights` and `terms` makes **exactly the same draw calls as before** the estimate work. Every estimate-only branch is gated on `docType === 'estimate'` or on one of those three fields, and the invoice paths keep their arithmetic. This was checked by rendering a fixed set of invoices (all three layouts, tax modes S/AE/E, with and without delivery period, project and category, zero items, a second font, one page up to nine pages including closing-only tail pages, German and French) before and after, and comparing the decoded page content streams: identical.

Estimate differences, in reading order:

- **Meta row** gains "GÜLTIG BIS" (`pdf_valid_until`). In Modern and Typewriter the row is laid out by `metaSlotXs()`: equal slots as before, unless a value doesn't fit its slot (a delivery period next to four slots), then the entries are packed by width with equal gaps. DIN 5008 adds the row to its info block and, for estimates only, moves the label column left as far as the widest label needs ("VALABLE JUSQU'AU" is wider than the 15 mm the invoice labels get), keeping the value column where it is. DIN prints "Kostenvoranschlag KV-…" in the subject where an invoice prints "NR. RE-…"; Typewriter, which has no document label on an invoice, prints `docLabel` above the project title.
- **Options**: the optional items follow the regular ones in the same table, under a header (`drawOptionsHeader()`: "OPTIONEN" plus the note that they are not in the total; the note wraps under the label when it doesn't fit beside it). DIN numbers them on from the regular positions.
- **Closing block**: the deposit row under the grand total (`drawDepositLine()`, styled by the layout's own totals row; Modern shrinks the label to the space left of the amount), the VAT note, usage rights (`drawUsageRights()`, justified in Typewriter), the payment-terms sentence, the closing text, greeting and signature, then the acceptance block (`drawAcceptanceBlock()`: title, note, room to sign, two rules with "Ort, Datum" and "Unterschrift").
- An invoice with `estimateRef` prints `pdf_estimate_ref` ("Bezug: Kostenvoranschlag … vom …") above the intro in every layout (`drawEstimateRefLine()`), and an invoice with `usageRights` prints the same usage-rights block under its totals.

### Item flow with options

`buildItemFlow()` turns the regular and optional items into one list of entries `{ item, pos, option, head }` with one height each, which `paginateItems()` paginates as before. The first optional row carries the options header (`head`), and its height is the measured header plus the row, so the header can never end a page alone. For an invoice the flow is the item list with the same heights, so pagination doesn't change.

### Terms and conditions pages

`measureTermsPages()` and `drawTermsPages()` run the same flow (`flowTerms()`), once under `measure()` to count the pages and once for real. The T&C always start on a new page after the last item/closing page, with the heading `pdf_terms_title` and a smaller body size (8–8.5 pt), justified through `drawJustifiedParagraphs()`. Each T&C page gets the layout's continuation mini-header and footer, and the "X / Y" total is the item pages plus the counted T&C pages, so the count is known before page 1's footer is drawn. Estimates print them when `attachTerms` is on and the snapshot isn't empty; invoices when the invoice object carries `terms`.

## Consequences

When a layout's drawing code changes, its pagination follows automatically. New spacing goes into the drawing functions, never into a separate reserve constant.

A change to an invoice code path must keep the draw calls of an invoice without `estimateRef`, `usageRights` and `terms` identical, or be a deliberate, documented change to the invoice PDF.
