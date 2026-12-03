# 4. EN 16931 computation, XML and PDF/A

- Status: accepted
- Date: 2026-12-01

## Context

Invoices are Factur-X / ZUGFeRD EN 16931 (Comfort). A validator rejects totals that don't reconcile, and verapdf rejects a PDF/A-3 that lacks any required piece.

## Decision

### Totals: `computeTotals()` is the single source of truth

`computeTotals(items, mode)` is a pure function. `calcTotals()` runs it on the form's items and renders the result. The same computation feeds the on-screen totals, the `net`/`tax` stored on history snapshots (and statistics recomputed for older snapshots), the XML monetary summation and the PDF:

1. Per line: `lineNet = round(qty × price)` (BR-CO-22).
2. Per VAT group: `basis = Σ lineNet`, `categoryTax = round(basis × rate / 100)` (BR-CO-17).
3. Header: line total = Σ lineNet = Σ basis; tax total = Σ categoryTax; grand = line total + tax total.

`round2()` rounds half away from zero, symmetric for negatives, via decimal-string shifting (`Math.round(abs + 'e2') + 'e-2'`), so a real half cent rounds up despite binary float error (42.50 × 19 % → 8.08, not 8.07). `round2()` is also applied to running sums, to absorb floating-point drift on already-rounded inputs. `buildXML()` reuses `totals.groups` rather than regrouping, so the breakdown always matches the header summation.

### Quantities and prices are held at two decimals

`itemAmount()` stores them at two decimals, because that is what the PDF prints and the only precision the XML carries (`BilledQuantity` and `ChargeAmount` are written with `toFixed(2)`). If more precision stayed in state, `qty 1.555 × 10.00` would print and emit as `1.56 × 10.00` against a line total of 15.55, and EN 16931's line cross-check would reject the invoice. Every path that puts a number into an item goes through `itemAmount()`.

### Tax categories

- Exemption reasons use the CEF VATEX code list.
- **S** (BR-S-02): the seller VAT ID (BT-31) is required, so a missing one blocks emission. BT-32 and BT-63 would also satisfy the rule, but the app has no fields for them. **Z** and **E** have the same rule (BR-Z-02, BR-E-02) but only get advice, so sellers under a VAT exemption without a VAT ID (French *franchise en base*) can still issue invoices until a BT-32 field exists.
- **S** (BR-S-05): a standard-rated line must have a rate above zero. The rate dropdown still offers 0 % in mode S, but a 0 % line in mode S is a blocking problem that points to another tax mode or a separate invoice for those lines.
- **Z** (BR-Z-10): no exemption reason text or code.
- **O** (BR-O-5): no VAT rate at all, but the breakdown needs an exemption reason (VATEX-EU-O). BR-O-02 (no seller or buyer VAT ID on an invoice with an O line) is **fatal**, so the XML omits both `SpecifiedTaxRegistration` elements in mode O. The PDF still prints the VAT IDs, and the stored seller keeps its VAT ID for other invoices.
- **AE** (reverse charge): BR-AE-02 requires the seller VAT ID (BT-31). BT-32 and BT-63 would also satisfy the rule, but the app has no fields for them, and SIRET maps to BT-30 (legal registration), which is not a substitute. BR-AE-04 requires the buyer VAT ID (BT-48), and nothing can stand in for it. Both block emission.
- The reverse-charge invoice note carries `SubjectCode` **TXD** (tax declaration, UNTDID 4451, present in the Factur-X EN 16931 codedb). It used to be AAK, which means "price conditions".
- **Reverse-charge footnote heuristic.** If a picked footnote preset reads like a reverse-charge note (`reverse charge|autoliquidation|steuerschuldnerschaft`) but lacks the legal sentence (`Art. 196`), the sentence is prepended in the invoice language.

### Negative amounts

BR-27 forbids a negative item net price, so a negative unit price is a blocking problem whose message points to a negative quantity instead. A negative line total from a negative quantity (a discount or credit line) is valid and stays advice. All three layouts print every VAT group whose basis is not zero, negative ones included, so the PDF's breakdown matches the XML.

### Delivery date and billing period

BT-72 (actual delivery date) falls back to the issue date when no delivery date is entered. The billing period (BG-14) uses **only explicitly entered dates**: with just an end date the XML carries only `EndDateTime`, because borrowing the issue date as the start produced a period that ended before it began (BR-29). An end date before an entered start date is a blocking problem.

### XML text

Everything `buildXML()` and the XMP packet write as text goes through `xmlEsc()`: `esc()` plus removal of the C0 control characters XML 1.0 forbids (all but tab, LF and CR) and U+FFFE/U+FFFF. Text pasted from Word can carry U+000B, which made the XML not well-formed.

### Legal registration (BT-30 / BT-47)

The SIRET field maps to the legal registration identifier. Its `schemeID` follows ISO 6523: 9 digits are a SIREN (`0002`), 14 digits a SIRET (`0009`). Anything else, such as a foreign register number, is written without a `schemeID` rather than with a wrong one.

### Countries

EN 16931 `CountryID` is ISO 3166-1 alpha-2 only. A typed alpha-3 code (DEU/FRA/USA) is collapsed to alpha-2 when the field loses focus, so what the user sees matches what is saved. It is also converted again before XML emission. Unknown but well-formed two-letter codes pass through. Inline VAT-ID validation also accepts an alpha-3 country that hasn't been collapsed yet, so the strict per-country pattern still applies while the field waits for its blur.

### IBAN

BT-85 (`AccountName`) is the **account holder**, so the XML writes the seller name there. The "Bank name" field is printed on the PDF only; it used to land in BT-85.

`isValidIBAN()` does the full check (length 15–34, structure, MOD-97 = 1) but **does not block XML emission**. The spec only requires syntactic well-formedness, and users may issue invoices with placeholder bank data. A problem shows up in the Validate checklist.

### Estimate reference (BT-14)

An invoice made from an estimate ([ADR 17](0017-estimates.md)) carries the estimate number as **BT-14** (sales order reference, issued by the seller): `ram:SellerOrderReferencedDocument/ram:IssuerAssignedID` in `ApplicableHeaderTradeAgreement`. The CII schema orders that element after `SellerTaxRepresentativeTradeParty` and before `BuyerOrderReferencedDocument` and `ContractReferencedDocument`; the app writes none of those neighbours, so it directly follows `BuyerTradeParty`. It is written only when `invoice.estimateRef.number` is set, so the XML of an invoice without an estimate is byte-identical to 2.3.

### PDF/A-3 pieces

`embedFacturXIntoPDF()` first removes any existing `factur-x.xml` / `zugferd-invoice.xml` attachment (from the `EmbeddedFiles` name tree, the catalog `/AF` array and the file-spec objects), so re-embedding into a PDF that already carries an invoice leaves exactly one. It then attaches `factur-x.xml` (`AFRelationship.Alternative`), sets the Info dictionary, and adds the sRGB output intent, the XMP packet and a random trailer `/ID`. The XMP packet is encoded as **UTF-8** before it is compressed, like the XML attachment: handing pdf-lib a JS string truncates every character to one byte, which broke the BOM and every non-ASCII character (PDF/A 6.6.2.1). The XMP **mirrors the Info dictionary** (dc:title, dc:creator, xmp:CreateDate, pdf:Producer) because strict PDF/A-3 verifiers expect those fields in XMP, not only in the legacy Info dictionary. **Embedding into someone else's PDF** keeps what it can't vouch for: existing `OutputIntents` stay, and sRGB is added only when there are none. `pdfaid:part 3` is stamped only if the source's XMP already declares PDF/A-2 or PDF/A-3 (`pdfaPartOf()`); a PDF/A-2 file becomes PDF/A-3 by gaining the attachment. Any other PDF still gets the XML, but its XMP carries no `pdfaid`, and the embed modal warns as soon as the file is chosen (and again in the result toast) that the result is not PDF/A-3 and so not a conforming Factur-X file. Stamping `pdfaid` on an arbitrary PDF claimed a conformance the file didn't have. The generate path and the embed-into-existing-PDF path save with identical options (`useObjectStreams: false`), so downstream validators see the same structure from both.

## Consequences

- Any new number entering an item must go through `itemAmount()`, and any new total must come from `computeTotals()`.
- None of the PDF/A steps can be skipped without failing verapdf.
