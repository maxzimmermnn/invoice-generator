# 9. PDF layouts

- Status: accepted
- Date: 2026-12-01

## Decision

### Shared address and footer helpers

- `formatPartyAddress()` gives Modern and Typewriter one field order: line 1, zip + city, country, [email, phone], VAT, SIRET, [reference]. Empty fields drop out.
- **DIN 5008 uses Form B** and its own address block. The recipient block starts 50 mm from the top, holds at most 9 lines and doubles as the envelope window, so it stays strictly postal. Buyer email and phone print in the other layouts but are deliberately left out here, and so is the centred bank line (DIN 5008 has its own 3-column footer).

### Justified paragraphs

`drawJustifiedLines()` stretches each wrapped line to fill the width by adding equal space between words. Three kinds of line stay left-aligned: the last line of a paragraph (otherwise a final "law)." gets spread across the page), single-word lines, and lines whose words already overflow. This works with monospace fonts because pdf-lib places each word at a fractional x position. `drawJustifiedParagraphs()` justifies paragraph by paragraph (split on hard line breaks), so each paragraph's last line stays left-aligned. It uses the same number of rows as `wrapText()`.

### Pagination

Item heights are computed up front and grouped into pages, so a page never starts an item it can't finish. Page 1 reserves room for the full header, continuation pages have a mini-header, and the last page must leave room for the closing block (totals, payment note, greeting, signature, footnote). If it can't, a closing-only tail page is added. Zero items still produce one page. An item taller than a whole page is placed anyway rather than split. Page numbers ("X / Y") appear only when there is more than one page.

## Consequences

The pagination budgets are estimates today; see [#12](https://github.com/maxzimmermnn/invoice-generator/issues/12).
