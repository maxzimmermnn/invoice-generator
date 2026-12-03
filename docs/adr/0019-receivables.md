# 19. Open and overdue invoices (receivables)

- Status: accepted (3.1.0)
- Date: 2026-12-03

## Context

The history ([ADR 8](0008-history-and-statistics.md)) knows every exported invoice, its amount and its due date, but not whether it was paid. Freelancers want to see what is still owed and what is late. There is no bank or e-mail connection: payments are marked by hand.

## Decision

### 1. Data model

- An **exported** snapshot gets an optional `payment` object:

  ```js
  payment: {
    status: 'open' | 'paid' | 'void',
    paidAt,     // 'YYYY-MM-DD', only with status 'paid'
    voidedAt,   // 'YYYY-MM-DD', only with status 'void'
  }
  ```

- `recordHistoryEntry()` gives every new export `{ status: 'open' }`. A correction (same number, same buyer, ADR 8) replaces the snapshot but **keeps its existing `payment`**: re-exporting a paid invoice doesn't reopen it. Two edge cases follow from that: a correction of an exported snapshot **without** `payment` stays without one (it stays in the §3 flow, because re-exporting an old invoice says nothing about whether it was paid), and an export that replaces a hand-entered draft with the same number and buyer is a new receivable and gets `{ status: 'open' }`.
- **Drafts** (hand-entered past invoices, `getSnapshotStatus() === 'draft'`) never get a `payment` and never count.
- **No schema bump.** The field is additive: `sanitizeHistoryEntry()` already spreads unknown fields, older versions ignore it, and a 3.1 backup restored into 3.0 keeps it. `sanitizeHistoryEntry()` keeps `payment` only on exported snapshots, through `sanitizePayment()`: an unknown status drops the whole field (the entry becomes "unknown", §3), a malformed or impossible `paidAt`/`voidedAt` is removed. "Impossible" means not a calendar date (`2026-02-30`, `2026-1-5`, a number); a `paidAt` before the invoice date is kept, since prepayments exist and only the popover (§5) prevents it. `paidAt` survives only with `paid` and `voidedAt` only with `void`, so a reopened entry carries no stale date. A `payment` that isn't a plain object counts as an unknown status. **Unknown keys inside `payment` are kept**, so a later version can add partial payments (`payments: [{ date, amount }]`, with `status` still authoritative) without 3.1 deleting them on load.
- **Identity.** A snapshot is addressed by `snapshotKey(snap)` = `` `${ts}:${number}` `` (the key Home's history rows already use). Every payment write is **read-modify-write**: re-read the stored history, find the entry by key, change only its `payment`, write back. A write for a key that is gone (deleted in another tab) is a no-op and says so.
- **Writes in detail** (`setSnapshotPayments()`, which `setSnapshotPayment()` wraps): the stored history is re-read and sanitized; only when it can't be read (no key, blocked storage, broken JSON) does the write fall back to `state.history`. `payment: null` removes the field (Undo of a first decision in §3 goes back to "unknown"). A payment that `sanitizePayment()` rejects, or any payment on a draft, is refused with `ok: false` and changes nothing. Each result is `{ key, previous, ok }` (`ok` is extra to the contract, so a bulk caller can see which keys were gone); `previous` is the sanitized payment before the write, or `null`. If no entry changed, nothing is written and nobody is notified. If the write fails, `state.history` is put back and every result says `ok: false` (the storage layer's "save failed" toast has already shown). After a successful write the History modal list is re-rendered and `notifyHistoryChange()` fires.
- **Notifications.** `notifyHistoryChange()` fires after every change of `state.history` or of the history-enabled flag: `recordHistoryEntry()`, the payment writes, deleting one entry and clearing all in the History modal, adding a past invoice, the history toggle in the History modal, a backup import that carries `history` or `history_enabled`, and the cross-tab `storage` reload of the history key. The first `loadHistory()` at startup doesn't fire it; subscribers render on their own first paint.

### 2. Derived values (never stored)

`today` is always a parameter (`'YYYY-MM-DD'`, local date), never read inside receivables.js.

- **Due date:** `form.due`. A snapshot without it (older than due-date support) uses `date` + the current default due days and is flagged `dueEstimated` ("due date estimated" in the UI). Without a date either, the save date (`ts`, as a local date) stands in. Callers pass `storedDueDays()`; without `dueDays` receivables.js uses `DEFAULT_DUE_DAYS` (14, the app's default chip). All date math runs on UTC-noon `Date`s built from the ISO parts, so a DST change can't move a day.
- **Kinds:** `draft` (never counts), `unknown` (exported, no `payment`; never counts, see §3), `open`, `overdue` (open and due < today), `paid`, `void`.
- `daysUntilDue` (due − today, ≥ 0 for open) and `daysOverdue` (today − due, ≥ 1 for overdue). Due today is open, not overdue: "due today".
- **Amount** = `total` (= `totals.grand`; with reverse charge that is the net), rounded with `round2`. **Per currency, no FX conversion**, like statistics; a snapshot without a currency counts as `EUR`, as in statistics. Sums are rounded with `round2` after every addition.
- **Aging buckets** over overdue invoices by `daysOverdue`: `1–30`, `31–60`, `> 60` (so 30 → first, 31 → second, 60 → second, 61 → third).
- **Per-currency summary** lists only currencies with at least one open (or overdue) invoice, sorted by open sum, largest first (ties by code). All three buckets are always present. `oldestOverdueDays` is `null` while nothing is overdue.
- **Sorting:** open and overdue by due date, oldest first (ties: lower number first, compared numerically, so `R-9` before `R-10`; no due date last); paid by `paidAt`, newest first; void by `voidedAt`, newest first. Entries without the date go last, ties by save time, newest first.

### 3. Older invoices without a status ("Altbestand")

- Exported snapshots without `payment` are **unknown**. They are not in any sum, count or list except the hint below, because counting years of paid invoices as open would make the card useless.
- Home shows a hint "N older invoices without payment status" while any exist, with three choices:
  - **Mark all before [date] as paid** (date field, default today − 30 days). Entries whose invoice date is before the cutoff become `paid` with `paidAt` = due date, or the invoice date without one, never later than today. Entries on or after the cutoff become `open`.
  - **Go through them** opens a dialog listing every unknown entry with a checkbox (checked = paid, pre-checked when it is before the cutoff). Saving marks checked ones paid (same `paidAt` rule) and the rest open.
  - **Later** hides the hint until the next start of the app, for the entries it was shown for: it remembers their keys in memory, so entries that arrive later (an old backup restored, another tab) bring the hint back. It is not stored: unknown entries keep coming back until they are decided.
- Precisely (`legacyPayments()`): the invoice date is `date`, else `form.date`, else the local date of `ts`. With `paidKeys` the cutoff is ignored. `paidAt` is the actual `form.due` (never an estimated one) or the invoice date, raised to the invoice date if the due date lies before it, then lowered to `today` if it lies in the future; for an invoice dated in the future "not after today" wins. Without a valid cutoff and without `paidKeys`, everything becomes open. Drafts in `entries` are skipped. `unknownEntries()` returns the snapshots themselves, newest first, ready to pass on.
- After a decision every affected entry has a `payment`, so the hint disappears. Each decision offers **Undo** in its toast (restores the previous state of exactly those entries).
- An old backup restored later brings unknown entries back, and the hint with them. That is the intended path for backups without `payment`.

### 4. History limit (amends ADR 8)

`HISTORY_LIMIT` (1000) **never drops an open invoice** (open or overdue). Trimming, done by `trimHistory(list, limit)` for both `recordHistoryEntry()` and past-invoice entry, removes in this order, oldest first within each group: drafts, then paid and void, then unknown. If only open invoices are left, the history stays above the limit: losing a receivable is worse than a larger store. ADR 8's "the oldest is dropped" is replaced by this rule. "Oldest" means furthest down the newest-first list, as before, not the smallest `ts` or invoice date: a past invoice entered today sits at the top. `trimHistory()` returns a new array in the original order. A backup import isn't trimmed, as before. In the extreme case of a full history with nothing but open invoices, a newly entered past invoice is itself the only draft and is the one dropped; that is accepted, since a draft only feeds statistics.

### 5. Changing the status

- **Mark as paid** opens a small popover from the row's button (`transform-origin` at the button, ADR 12) with the payment date: default today, not before the invoice date, not in the future. For an invoice dated in the future (a prepayment) the lower bound is dropped, so it can still be marked paid today. Confirm writes `{ status: 'paid', paidAt }`.
- **Void** writes `{ status: 'void', voidedAt: today }`. **Reopen** (from paid or void) writes `{ status: 'open' }`.
- No confirmation dialogs: every change offers **Undo** in its toast (ADR 18's toast action, ⌘/Ctrl+Z included), which writes back the exact previous `payment` through `revertSnapshotPayment(s)`. Undo only reverts an entry whose payment is still the one the change wrote, so it never overwrites a later change (another tab, a restored backup); and it finds the entry again by number and buyer when its key changed, because a correction re-export gives the snapshot a new `ts`.
- **Reopen from the History modal:** paid and void rows there have **Reopen** (with Undo), because void invoices are not listed on Home and the paid list on Home is limited.
- Deleting a snapshot in the History modal stays as it is (with its confirmation); a deleted invoice is gone from the receivables too.

### 6. Where it shows

- **Home, card "Open invoices"** (above the estimates): per currency one row with "Open: sum · n invoices" and "Of which overdue: sum · n · oldest X days", and an aging bar with the three buckets (count and sum as text, the bar is decoration). List with filter chips Open | Overdue | Paid, the first 8 rows in the list's order (§2) and "Show all (n)" (opens the History modal with the matching payment filter). Row: number, buyer, amount, due text ("due in 5 days", "due today", "9 days overdue"), actions **Paid**, **Open**, menu (**Void**, **Reopen**). Empty states: "All paid" for Open, "Nothing overdue", "Nothing marked as paid yet". With history recording switched off, the card says that new invoices won't appear.
  - The **Open** chip lists open and overdue invoices together, by due date; the History filter "Open" matches the same set, so the "Show all (n)" counts agree. The chips are hidden while all three lists are empty.
  - The row menu offers **Void** on open and overdue rows and **Reopen** on paid and void ones. Void invoices appear only in the History modal, not on Home.
- **Open** loads the snapshot into the invoice editor **unchanged** (number, date and due date kept), through `requestReplaceInvoice()`. Exporting it again is then a correction (ADR 10), which keeps the payment (§1). `openSnapshotUnchanged(snap, from)` maps the snapshot to the editor's `InvoiceDraft` shape and loads it with `applyInvoiceDraft()`; the due date is kept by setting the due days to the gap between invoice date and due date. The estimate reference and the texts are kept too. It then calls `markInvoiceExported()`, so an untouched exported invoice doesn't show up as "Resume draft". The existing Load (a clone with a new number) is unchanged.
- **Paid popover keyboard:** Enter confirms, Esc and an outside click close it, and tabbing out of it (past its last control, or Shift+Tab from the date field) closes it and returns focus to the Paid button.
- **Overdue is not colour-only** (ADR 11): the due text says "overdue", is set in bold and the row carries a text badge; colour, if any, uses tokens with AA contrast in light and dark.
- **History modal:** a payment badge per exported row (Open, Overdue, Paid, Void, No status), in the total column so long buyer names keep their room, and a payment filter next to the period filter. The search stays. `presetHistoryFilter({ search, period, payment })` lets Home open the modal with a filter set ("Show all" of the invoices section resets the payment filter to all).
- **Invoice editor:** the existing buyer hint (`updateBuyerHistoryHint()`) adds "2 open invoices, 1 overdue" for the chosen buyer (buyer name compared like the duplicate-number check).
- **Home stats card** adds "Overdue" with the overdue sum in the card's leading currency.
- **Today moves.** `onDayChange(fn)` (day.js) fires when the local date changed: checked on `focus` and `visibilitychange`, and by a timer set to the next local midnight. Home, the receivables card and the estimate list re-render on it, so an app left open overnight is right in the morning.
- **Several tabs:** payment changes go through the history key, so the existing `storage` listener (ADR 6) reloads `state.history`; `onHistoryChange(fn)` notifies Home, the History modal and the buyer hint, in this tab after a local write and in other tabs after the reload.
- **Help:** a topic "Open invoices" in de/en/fr (ten topics). No new keyboard shortcut: the row buttons and Undo (⌘/Ctrl+Z) cover it.

### 7. Not in scope

Partial payments, payment reminders and dunning PDFs, a dock badge, e-mail. The model leaves room for partial payments (§1).

### 8. Unchanged

The Factur-X pipeline, XML and the PDF layouts are untouched: `payment` lives only in the history snapshot. Backups already carry the history; `payment` survives export and import through `sanitizeHistoryEntry()`, and backups without it land in the "Altbestand" flow (§3).

## Public API

**receivables.js** (pure: no DOM, no storage, importable in Node; imports only `utils.js`):
`PAYMENT_STATUSES`, `AGING_BUCKETS`, `DEFAULT_DUE_DAYS`, `isValidISODate(iso)`, `daysBetween(fromIso, toIso)`, `sanitizePayment(raw, snap)` (without `snap` the draft check is skipped), `snapshotKey(snap)`, `isExportedSnapshot(snap)`, `snapshotDue(snap, { dueDays })` → `{ due, estimated }`, `paymentState(snap, today, { dueDays })` → `{ kind, due, dueEstimated, daysUntilDue, daysOverdue, amount, currency, payment }` (`payment` is the sanitized payment or `null`; `daysUntilDue` is set only for `open`, `daysOverdue` only for `overdue`), `computeReceivables(history, today, { dueDays })` → `{ currencies: [{ currency, openCount, openSum, overdueCount, overdueSum, oldestOverdueDays, buckets: [{ id: '1-30'|'31-60'|'61+', count, sum }] }], rows: { open, overdue, paid, void }, unknownCount }` (rows are `{ key, snap, state }`), `buyerReceivables(history, buyerName, today, { dueDays })` → `{ open, overdue }`, `unknownEntries(history)`, `legacyPayments(entries, { cutoff, paidKeys, today, dueDays })` → `[{ key, payment }]`, `trimHistory(list, limit, today)`.

**history.js** (data): `setSnapshotPayment(key, payment)` → `{ ok, previous }`, `setSnapshotPayments(changes)` (bulk, one write, `changes` = `[{ key, payment }]`) → `[{ key, previous, ok }]`, `onHistoryChange(fn)` → unsubscribe, `notifyHistoryChange()`, and `recordHistoryEntry()` / `sanitizeHistoryEntry()` as above.

**day.js** (UI): `onDayChange(fn)` → unsubscribe, `setupDay()`.

**receivables-view.js** (UI): `renderReceivables()`, `setupReceivables()`, `openPaidPopover(key, trigger)`, `closeReceivablesLayers()` → whether something closed, `isRecvRowMenuOpen()`, `isReceivablesLayerOpen()` (menu or popover; shell.js ignores bare keys while it is open), `closeLegacyModal()` (in shell's `MODAL_CLOSERS`), `openSnapshotUnchanged(snap, from)`.

## DOM ids

Home: `homeReceivables`, `homeReceivablesTitle`, `recvSummary`, `recvHistoryOff`, `recvLegacy`, `recvLegacyTitle`, `recvLegacyCutoff`, `recvLegacyApply`, `recvLegacyReview`, `recvLegacyLater`, `recvFilter` (buttons `data-filter="open|overdue|paid"`), `recvList`, `recvEmpty`, `recvEmptyTitle`, `recvEmptyBody`, `recvAll`, `homeStatOverdue`.
Layers: `recvPaidPopover` (`recvPaidTitle`, `recvPaidSub` (number · buyer), `recvPaidDate`, `recvPaidError`, `recvPaidConfirm`, `recvPaidCancel`), `recvRowMenu` (items `data-menu="void|reopen"`).
Modal: `recvLegacyModal` (`recvLegacyModalTitle`, `recvLegacyList`, `recvLegacyAll`, `recvLegacySave`, `recvLegacyCancel`, `recvLegacyClose`).
History modal: `historyPayFilter`. Buyer hint: the existing `buyerHistoryHint`.
Styles: `src/styles/21-receivables.css`.

## I18N keys

Prefix `recv_` (card, list, popover, menu, legacy flow), `pay_status_` (badges: `open`, `overdue`, `paid`, `void`, `unknown`), `msg_recv_` (toasts), `buyer_recv_` (buyer hint), `history_pay_` (History filter), `aria_recv_`, plus `home_stat_overdue`. The full list is in strings.js.

## Consequences

- A snapshot's `payment` is the only payment state; there is no separate key, so backup, cross-tab sync and history deletion need nothing new.
- Code that trims or replaces history entries must go through `trimHistory()` and keep `payment` on corrections.
