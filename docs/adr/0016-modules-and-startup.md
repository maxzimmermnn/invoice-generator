# 16. Topic modules and a fixed start-up order

- Status: accepted
- Date: 2026-12-01

## Context

All application logic used to live in one 7,700-line `main.js`, navigated by banner comments whose sections had drifted. "Live preview" also held the XML button and the validation popover, "YoY computation" held buyer hints, and "Init" wired listeners for every feature. Splitting it into ES modules raises two hazards that a single script doesn't have. First, modules import each other in cycles (`i18n.js` re-renders almost everything, and almost everything calls `t()`), and a top-level statement that runs during evaluation can hit another module's `const` before that module has evaluated (TDZ). Second, an imported binding is read-only, so one module can't reassign another module's `let`.

## Decision

- **One module per topic**, not per old banner. The module list is in CLAUDE.md. `stats.js` holds pure computations and `stats-view.js` the modal. `strings.js` and `help-content.js` hold only data.
- **Evaluation only declares.** A module's top level contains imports, function declarations and `const`/`let` with self-contained initialisers. Anything that does something (adding event listeners, migrating storage keys, detecting the language, initialising `state.seller`) lives in that module's `setup…()` function.
- **`main.js` owns the order.** It calls the `setup…()` functions in a fixed sequence (language first, since it migrates and detects the UI language, then seller, then event wiring), then `init()`. This mirrors the old top-to-bottom evaluation of the single file, but no longer depends on how the bundler orders cyclic modules.
- **State has one owner.** A module-level `let` is assigned only in its own module. Other modules call a function, such as `setStatsBuyerDrillDown()`, `openBackupModal({ fromOnboarding: true })` or `setInvoiceLang()`. Reading a live binding from another module is fine.
- **Views** (ADR 18): `views.js` owns the view state and notifies `onViewChange()` subscribers; modules that care (Home, shell menus, preview) subscribe in their `setup…()`. Home's first render comes from `init()`'s `showHome()`, not from a separate call. Observers that react to a language switch or to a modal closing (`MutationObserver` on `<html lang>` / `#historyModal`) are created in `setupViews()` / `setupHome()` too, never at evaluation.
- Leaf modules (`state.js`, `storage.js`, `helpers.js`, `utils.js`, `totals.js`, `strings.js`) import nothing from the app, so anything may use them at evaluation time.

## Consequences

- A new event listener goes into its module's `setup…()` function. If the module had none, add one and call it from `main.js`.
- The bundle is still one file. Rolldown concatenates the modules, and dev mode (`npm run dev`) loads them natively, so both paths have to start cleanly. They do, because nothing runs before `setup…()`.
