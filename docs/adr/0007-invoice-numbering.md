# 7. Invoice numbering

- Status: accepted
- Date: 2026-12-01

## Decision

- **Pattern tokens:** `{yyyy}`, `{yy}`, `{mm}`, `{dd}`, `{counter}` / `{counter:N}` (zero-padded to N, default 5).
- **One continuous counter**, stored as an integer holding the **last used** value. A stored value that is a full legacy number (`"2026-00357"`) is read via its trailing digits. Onboarding persists `start - 1` so that the very next invoice is exactly `start`. **Rerunning setup** on a configured app (a stored counter or pattern, or a seller name) pre-fills the stored pattern, `counter + 1` and the current seller values, and writes the counter only if the start value was changed. A start that would lower the counter shows an inline warning in step 2 and needs a second click. A genuine first run is unchanged.
- **"Next number"** continues from whatever is in the field: it increments the rightmost run of digits if there is one, otherwise it uses the pattern. "New invoice" deliberately bumps from the number on screen, so repeated clicks in one session keep advancing even though nothing has been generated yet. The counter itself is only persisted after an export has been saved: the generated PDF, the embed path and the XML-only download all record the number, so an XML-only export uses it up too. A cancelled save dialog records nothing.
- **Recording the counter.** `recordInvoiceNumber()` updates the counter only if the typed number **matches the saved pattern**, and reads the counter from the `{counter}` position via `patternToCounterRegex()`. A trailing number in a custom suffix (`INV-2026-00042-V2`) used to reset the counter to 2. `{counter:N}` pads but never truncates, so the regex matches "at least N digits". Otherwise the counter would silently stop advancing once it outgrew N.
- **Numbers are unique.** The export pre-flight refuses a number that history already holds for another buyer, and asks before re-exporting one for the same buyer as a correction ([ADR 10](0010-validation.md)). History keeps one snapshot per number and buyer ([ADR 8](0008-history-and-statistics.md)).
- **The counter only moves down on purpose.** A backup restore takes the highest counter it can find ([ADR 6](0006-persistence-and-migrations.md)).
