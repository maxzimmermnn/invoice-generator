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

`drawJustifiedLines()` stretches each wrapped line to fill the width by adding equal space between words. Three kinds of line stay left-aligned: the last line of a paragraph (otherwise a final "law)." gets spread across the page), single-word lines, and lines whose words already overflow. This works with monospace fonts because pdf-lib places each word at a fractional x position. `drawJustifiedParagraphs()` justifies paragraph by paragraph (split on hard line breaks), so each paragraph's last line stays left-aligned. It uses the same number of rows as `wrapText()`.

### Pagination

Item heights are computed up front and grouped into pages, so a page never starts an item it can't finish. Page 1 reserves room for the full header, continuation pages have a mini-header, and the last page must leave room for the closing block (totals, payment note, greeting, signature, footnote). If it can't, a closing-only tail page is added. Zero items still produce one page. An item taller than a whole page is placed anyway rather than split. Page numbers ("X / Y") appear only when there is more than one page.

**Every budget is measured, never estimated.** The draw kit's `measure(fn)` runs drawing code with painting switched off and returns its result, so the budgets come from the same functions that draw the page: the table header plus the table end (`drawTableEnd`), the continuation mini-header, and the whole closing block. Item heights use `descWidthFor(item)`, the same description width the row is drawn with, which depends on that row's formatted price. An invoice therefore gets a tail page only when its closing block really doesn't fit, and measuring and drawing can't disagree.

## Consequences

When a layout's drawing code changes, its pagination follows automatically. New spacing goes into the drawing functions, never into a separate reserve constant.
