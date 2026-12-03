# 12. Motion and materials

- Status: accepted
- Date: 2026-12-01

## Decision

### Springs (`src/motion.js`)

- Dependency-free (one offline file, so no Motion library). Springs are configured the Apple way: **damping ratio** (1 = critically damped, no bounce) and **response** in seconds, which is not a duration. The defaults are the `--spring-*` CSS tokens.
- `'default'` and `'fast'` never overshoot. `'bounce'` (0.8) is used only after a gesture that carried momentum.
- One shared rAF clock drives every running spring. `dt` is capped at 1/30 s so a stalled tab doesn't blow up the simulation. Integration is semi-implicit Euler at 240 Hz, with stiffness `(2π/response)²`, damping `4π·ratio/response` and mass 1.
- `.to()` re-targets from the current value and keeps the current velocity, so every motion can be interrupted. It resolves `true` when the spring comes to rest at that target and `false` if it is re-targeted or stopped first. Passing `velocity` (units/s) hands over a gesture's speed.
- `ElementMotion`: one spring per channel (x, y, scale, scaleX, opacity), all written once per frame. Inline styles are cleared at rest so no stacking context is left behind. Under reduced motion, transforms jump and opacity fades briefly.
- `presence()`: symmetric show/hide. Hide runs back along show's path, and either can interrupt the other. `open` (the state callers check) flips immediately, while `hidden` is set only once the exit finishes.
- `rubberband()` gives a soft boundary where resistance grows past the limit. `unrubberband()` is its inverse, so grabbing an element mid-spring past its limit doesn't make it jump.

### Where things move

- **Floating layers** (menus, popovers, tooltip) grow out of their trigger and shrink back into it. `transform-origin` is fixed in CSS for the ⋯ menu and measured for the others; the seller menu's origin is the chip's centre, measured on open (it hangs right-aligned from the chip in the header since 3.1.1). The tooltip's origin is set only on a fresh open, so moving between two tooltips doesn't swing it mid-flight. `show()` unhides immediately (scale doesn't affect `offsetWidth/Height`), so positioning measures the real box.
- **Modals**: the backdrop fades while the dialog rises from a slight scale, then leaves the same way. Both are springs, so Esc during the opening reverses it. The page behind steps back slightly, and so does the parent dialog under a stacked modal.
- **Tabs**: one underline element slides between tabs on a spring. It is a 1 px bar stretched with `scaleX`, so moving it is transform-only. The incoming panel enters from the side the tab order points to. Without JS, the CSS border on `.tab.active` still marks the active tab. Width changes (language, late font load) are followed without animating.
- **Views** (ADR 18): the editor scales up from the tile or row that opened it (0.96 → 1) while Home recedes (1 → 1.02) and fades; going back runs the same path to the same origin, and either direction interrupts the other. The outgoing view is frozen at its layout box so the incoming layout can take the space while it fades. Under reduced motion only opacity moves.
- **The header** doesn't fade as a whole on a view switch: only what changes (the title or breadcrumb, and the view-specific buttons) fades in, so the seller chip and ⋯, which stay put, don't blink.
- **Press feedback** happens on pointer-down: a near-instant press and a slightly slower release, so a quick tap still shows. Surfaces with a body scale down. Bare text targets (menu rows, tabs, links) dim instead, since scaling them only makes them wobble. Large drop zones dip only to 0.99, because 0.97 on a 400 px box is a lurch.
- Avoid changing an inherited custom property every frame (a value on `#appCard` restyles the whole form). Set the property on the element itself.

### Materials

- Translucent materials are used **only on floating chrome** (action bar, menus/popovers, the estimate row menu on Home), never on modals. They are built from `--card`, so both themes follow automatically.
- Anything coloured on a material gets a **solid fill** (e.g. the action bar's outline buttons get `--card` behind their label), so contrast never depends on what is scrolling underneath.
- The action bar floats over the scrolling panel. JS keeps three things in sync: the panel's bottom padding (the bar's height, `--action-bar-h`), the bar's right inset (the panel's scrollbar width, 0 for overlay scrollbars, so the thumb never slides under it) and the **scroll-edge shades**. These replace hard dividers and appear only where content really runs under the chrome. At ≤720 px the page scrolls instead of the panel, so the window is measured.

### Preferences

- Reduced motion doesn't mean no feedback. Springs and slides become short cross-fades, and press feedback keeps its dim but drops the scale.
- Materials become solid under reduced transparency, increased contrast, or where `backdrop-filter` is missing. A semi-transparent bar with no blur behind it is the worst of both.
