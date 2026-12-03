# 14. UI shell, theme and type

- Status: accepted
- Date: 2026-12-01

## Decision

### Shell layout

- **Full-viewport card.** The page doesn't scroll. The card fills the window and the form and preview panels scroll inside it, so the card's height stays the same across tabs. Below the preview breakpoint the form column alone can shrink (split-screen at half a laptop width). On small screens the page scrolls as a whole, because a viewport-locked card with inner scroll areas would trap content, and the action bar sticks to the bottom of the viewport.
- The form column is a **grid, not a flex column**. The tab panels span the last two rows and the action bar sits in the last row on top of them, so content scrolls under the bar's material. Every child is pinned to `grid-column: 1`, because the grid never overlaps auto-placed items and would otherwise open an implicit second column for the bar.
- The form column's `min-width: 600px` is what the items table needs. When space runs out the preview gives way first.
- `scrollbar-gutter: stable` keeps switching between tabs of different heights from nudging the layout sideways.
- **Two views share the card** (ADR 18). `#appCard[data-view]` and `[data-doctype]` drive visibility through `.editor-only`, `.home-only`, `.invoice-only` and `.estimate-only` (`styles/19-views.css`). The tab row, panels, action bar, divider and preview are hidden on Home by selector rather than by class, so the editor markup stays as it is. `#homeView` takes the grid rows of the tabs, panels and action bar and scrolls on its own; the form column spans the whole card on Home (no preview, no divider). The rules are `!important` for the same reason as `[hidden]` below, and skip `.view-leaving`, the frozen outgoing view of a transition.
- `[hidden] { display: none !important }`, because author `display` rules (flex/grid) on menus and panels would otherwise override the browser's `[hidden]`.

### Theme

- The theme is applied **before first paint** by an inline script in `index.html`, so the wrong theme never flashes. A stored preference of `light` or `dark` wins, and no key means "auto" (follow the system, live).
- With `{ animate: true }`, a real light/dark switch cross-fades through a view transition instead of jumping in brightness. A cross-fade isn't vestibular motion, so it stays on under reduced motion, just shorter. Where the API is missing, the switch is instant.
- **`--accent` vs `--accent-fg`.** `--accent` fills surfaces that carry white text (buttons, avatar, active chips) and has to stay dark in both themes, so dark mode does **not** override it. `--accent-fg` is the same red used *on* a surface (link text, borders, focus rings, `.field-error`) and is lightened in dark mode so it clears AA against card, panel, background and accent-soft. The hover variants follow suit: the fill darkens in both themes, while on-surface text brightens in dark mode.
- **Field borders have their own token.** `--field-border` outlines or underlines every input, select and textarea and reaches at least 3:1 against `--card` and `--bg` in both themes (WCAG 1.4.11: the border is the only thing that shows where a field is). `--border-strong` stays the softer hairline for dividers, buttons, chips and menus, where 3:1 would make the card noisy.
- **Increased contrast** only ever *raises* contrast over the base tokens (solid surfaces, hairlines become real borders, faint text becomes muted). It is scoped to `:root:not([data-theme="dark"])`, because a later block on plain `:root` would beat the dark theme's rule of equal specificity.

### Type

Tracking and leading change with size, never one value for all. Display sizes (18 px+) tighten, titles (14–16 px) barely do, and body text stays at 0. Uppercase captions go the other way: the smaller, the wider (0.05em at 9–10 px, 0.04em at 11 px, 0.03em at 12.5 px). Values stay modest because Plex Sans isn't bundled, so on macOS headings render in SF, which applies its own optical tracking.

### Dates in the interface

The interface shows dates as `formatUIDate()` (i18n.js): two-digit day and month in the UI language's order (de `06.12.2026`, fr `06/12/2026`, en `06/12/2026`, British order, since the documents are European), so Home, the history, statistics and the editor agree with each other and with the PDF's `dd.mm.yyyy`. Date inputs stay native.

### Field heights

Fields that can stand next to each other have a fixed height instead of padding plus line height: `--field-h-underline` (38 px) for the underline fields (`.u-field input/select`, `.u-input`), `--field-h-box` for boxed fields (`.input-box`, `.select-box`, the modal grid) and `--field-h-box-sm` for the seller and onboarding grid. A date input's height otherwise comes from the engine: WebKit pads `::-webkit-datetime-edit` and its fields wrapper, so a date field ended up 2–3 px taller than the text field beside it and its underline sat lower. Those pseudo-elements get `padding: 0`, and `::-webkit-date-and-time-value` loses its margin and inherits the text alignment. Rows of fields (`.field-cols`, the grids' labels) align to the bottom, so the lines stay level when one label wraps to two lines.
