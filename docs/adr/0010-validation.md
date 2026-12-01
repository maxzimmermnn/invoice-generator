# 10. Validation

- Status: accepted
- Date: 2026-12-01

## Decision

- **Inline validators never block.** They run on input/blur and mark the field (red underline + `.field-error`), but never stop saving or PDF output. Strict VAT-ID patterns exist only for DE and FR. Other countries get a generic shape check (country prefix + 2–12 alphanumerics).
- **One surface answers "what is wrong with this invoice".** The Validate popover above the action bar is both the manual checklist and the export pre-flight, so the two can never disagree. `collectInvoiceProblems()` is the list both render. `blocking` entries stop the export and the rest are advice. Blocking problems differ in **weight as well as colour**, so the difference survives a greyscale display.
- **Export pre-flight shows everything at once.** `buildXML()` throws on the first problem it finds, which used to surface as a single disappearing toast about a field that might be on another tab or inside the closed seller dropdown. Now the export renders every blocking problem into the popover and jumps to the first one. A problem tied to a field is a button that reveals it, switching tabs, opening the seller dropdown into edit mode or expanding a `<details>` as needed.
- The manual run reports three groups (XML well-formedness, field rules, IBAN), each showing either its problems or one ✓ line. An XML failure that no field rule explains gets its own line.
- XML parse errors are found with `getElementsByTagName('parsererror')`. Firefox puts `<parsererror>` in a non-default namespace that `querySelector` won't match.
- The outside-click handler that closes the popover ignores `#btnPDF`. A blocked export renders into this same popover while its click is still bubbling, and without the exception the popover would open and close in one gesture.
- Onboarding's placeholder IBAN is `DE36000000000000000000`: an all-zero account with a valid MOD-97 checksum, so it passes structural validation but can't belong to a real account.
