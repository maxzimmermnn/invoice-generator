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

### Header row

- One row, `align-items: center`, no wrapping: the title or breadcrumb on the left (`flex: 1 1 auto; min-width: 0`) and the actions on the right (`flex: 0 1000 auto`, with a floor of their buttons in the avatar-only state: two 34 px buttons on Home, three in the editor). `min-width: min-content` can't be that floor: it counts the chip's full label, so the chip would never shrink. The actions absorb a lack of space first (the seller chip gives way, below); only when they are down to their minimum does the document name in the breadcrumb ellipsize, so the header never overflows the card.
- The **seller chip** gives way in a fixed order: first the VAT ID goes (`chip-no-vat`), then the name ellipsizes, and once fewer than five characters' width would remain only the avatar is left (`chip-avatar-only`, 34 × 34 like the icon buttons). Pure CSS can't express "drop this part first when the row overflows" in both engines, so `fitSellerChip()` (seller.js) measures on a `ResizeObserver` of the header, the title and the breadcrumb's `<h1>`, and on every chip update. The chip's accessible name is always the full "name · VAT ID" (`aria-label`, the visible label is `aria-hidden`); while the chip is shortened the same text is its `title`.
- The **seller menu** hangs from the chip, right-aligned to it. `placeSellerMenu()` sets its `right` from the chip's measured edge and clamps it to the window with an 8 px margin, and sets the `transform-origin` to the chip's centre (ADR 12). The `s_*` inputs stay in the menu (ADR 15).
- On Home the header row takes the same width as Home's content (`--home-max`, centred), so the title and the actions line up with the tiles ([ADR 18](0018-home-and-navigation.md)). That holds with overlay scrollbars (the macOS default, and the desktop app). With classic scrollbars Home's scrolling area is narrower by the scrollbar, so the right edge (and, when centred, both edges) shifts by up to its width; `scrollbar-gutter: stable both-edges` would fix the centred case only by moving the left edge in the padded steps, which is the more visible line, so it isn't used. The narrow padding (16 px) follows the window (`max-width: 720px`) on both the header and Home, not Home's container, so the two can't disagree between 720 and 750 px.

### Radii

Five tokens in `01-theme-tokens.css`, by role, never by look:

| Token | Value | For |
| --- | --- | --- |
| `--radius-xs` | 4 px | badges, status pills in tables, tags, inline code, focus outlines on headings |
| `--radius-sm` | 6 px | buttons (also `btn-sm`, `btn-icon`), boxed inputs and textareas, chips (+14d, buyer chips, filters), menu entries, the seller chip |
| `--radius-md` | 10 px | tiles, cards, tables, popovers, menus, banners, toasts, tooltips |
| `--radius-lg` | 14 px | the app card and its columns, modals |
| `--radius-full` | 999 px | only round things: avatar, switch, dots, the "?" button |

A surface nested in another with padding gets the outer radius minus the padding, so the corners stay concentric: the filter segment is `calc(var(--radius-sm) + 2px)` around 2 px of padding, its buttons `--radius-sm`. Tiny marks derive from a token (`calc(var(--radius-xs) / 2)` for the aging swatches). `src/styles/` has no other `border-radius` value than a token, `0` or a calculation from tokens.
