# 13. Live preview and the preview divider

- Status: accepted
- Date: 2026-12-01

## Decision

### Preview

- The rendered PDF shows in an iframe next to the form from **1024 px** up. The breakpoint appears twice, as `PREVIEW_MEDIA_QUERY` in `preview.js` and as `@media not all and (min-width: 1024px)` in `styles/16-responsive-print.css`, and the two must match. The CSS is written as the exact negation of the JS query: `max-width: 1023px` left a gap at fractional widths (1023.5 px under zoom) where neither applied. The `width < 1024px` range syntax would say the same but needs WebKit 16.4, newer than the desktop app's macOS 11 floor guarantees.
- The preview shows the document in the editor: `generateEstimatePreviewPDFBytes()` when `currentDocType()` is `estimate`, the invoice otherwise. While the view and the form disagree (an estimate is being opened or closed) nothing renders, and **nothing renders while Home is shown**. Entering the editor (`onViewChange`) renders at once instead of waiting for the debounce, so the previous document's PDF is never left on screen.
- Preview renders are layout only. They skip XML embedding, the PDF/A output intent, XMP and the trailer ID.
- Renders are debounced (300 ms) and **paused while the pointer is over the preview**, so scrolling inside the PDF viewer doesn't get reloaded underneath the user. A change that arrives mid-render triggers another render. If the preview is switched off mid-render, the result is dropped and the bytes are freed.
- The iframe URL carries `#view=Fit`, so Chrome, Safari and Firefox fit the page to the frame instead of opening at 100 %.
- **A failed render is shown, not just logged.** The previous PDF stays on screen and looks current, so the status turns into a warning until the next successful render. The export path validates separately. This is about the preview being out of date, not the invoice being wrong.
- WebKit's PDF viewer keeps the scale it loaded with, so a narrower column would clip the page. Only a fresh render refits it. Width changes therefore trigger a render, once after a drag has settled and never per frame. Width 0 means hidden, and the media-query listener handles coming back from that.

### Divider (desktop app only)

- The divider takes no layout space. Its grab strip straddles the form column's border and reaches further into the preview side, which keeps it clear of the form's scrollbar.
- **CSS limits are authoritative:** form `min-width: 600px`, preview 360 px to 50 % of the window. The limits sit on the columns, so they stay correct while the window resizes. JS mirrors them only to clamp the stored value and the ARIA range. With the preview present, the card itself has no min-width (600 + 360 fits within 1024), because overflowing the centring flexbox would clip its left edge for good.
- The width is written as the pane's own inline `flex-basis` (the one deliberate non-transform animation, because it *is* the gesture), never as a custom property on `#appCard`, which would restyle the whole form every frame.
- A saved width is applied **unclamped**. A width saved in a large window comes back once the window is large enough again, and CSS limits it until then.
- **Rubber-banding.** Past either limit, the divider follows with growing resistance. On release it springs back to the limit with the pointer's velocity, the one place a spring may bounce. While the pointer or spring is moving, `html.preview-resizing` lifts the CSS limits, disables pointer events on the iframe (which would otherwise capture them and stall the drag) and blocks re-rendering. One render runs after the spring settles. It calls `renderPreviewNow()` directly, because a release at a limit can leave the pointer over the pane, and the hover pause would keep the old scale.
- Grabbing the divider mid-spring continues from its on-screen position. When the arrow keys are already at a limit, a small push past it and back signals "this is the end" instead of doing nothing.
