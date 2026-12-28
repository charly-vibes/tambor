# Add styled view nodes

## Why

The view model cannot say how large or heavy text is, and has no shadow
or styled box, so no backend can draw them. A filled
`roundedRectangle` draws square today: the canvas painter fills with
`fillRect` (`paintRoundedRectangle`), and the DOM backend paints the
square `with-color` wrapper while the rounded `div` stays transparent
(`threadColor`, `buildRectangle`). `path` only strokes.

A DOM-only prototype (`tambor-style-nodes.patch`, catitas conversation
`b3a0372f`) added `box`, `text`, `shape`, `clip` and `tilt` nodes that
carry raw CSS strings. It draws nothing on the canvas or text backends,
and no backend but the DOM could ever read its values.

## What Changes

No node type is added. Five existing nodes gain typed, optional fields,
so the closed Node union, the router's tags and the geometry tables keep
their rows.

| prototype | here | new field | constructor |
|-----------|------|-----------|-------------|
| `text` | `label` | `font?: Font` | `fontLabel` |
| `box` | `rounded-rectangle` | `shadow?: Shadow` | `roundedRectangle` options |
| `shape` | `path` | `filled?: true` | `polygon` |
| `clip` | `scissor` | `radius?: number` | `roundedScissor` |
| `tilt` | `rotate` | `pivot?: Vec2` | `rotateAbout` |

- `Font` is `{ size, weight?, family? }` and reaches the measure, so
  label bounds follow the font. `Shadow` is `{ x, y, blur, color }`.
  Fill, border and text color stay with `with-color`, `with-style` and
  `with-stroke-width`.
- Every backend draws every node. Backends agree on geometry; a backend
  drops only a paint detail it cannot express (font weight and family,
  shadow blur). There is no DOM-only node.
- A filled rounded rectangle is rounded on the canvas and DOM backends.
- Router: a rounded scissor clips pointer events to its outline, and a
  pivoted rotate maps them back about the pivot.
- `inspectView` reports a label's font.

## Non-goals

- No raw CSS strings in any node.
- No gradients, patterns or filters. The prototype's wood, paper and
  halftone need a typed paint model; that is a separate change.
- No layout, padding or alignment changes, and no font-aware line
  breaking beyond `wrapText` taking a font.
- No font loading: an app loads its faces before it mounts.
- No styled `button`; a button keeps the host font and chrome.
- No pixel parity between backends and no anti-aliasing or alpha
  compositing in the software canvas raster.

## Impact

- **Affected specs**: `view-model`, `backend-render`, `event-model`
  (ADDED only).
- **Affected code**: `src/label.ts` (`Font`, measure signature),
  `src/views/{nodes,transforms,geometry,fit,inspect}.ts`,
  `src/render/{backend,canvas-painters,painter,dom-painters,dom-painters-svg,dom-painters-transform}.ts`,
  `src/spa/font.ts`, `src/events/{dispatch,group-index}.ts`, the barrels,
  the surface snapshot.
- **Behavior change**: canvas and DOM pixels at the corners of filled
  rounded rectangles.
- **Depends on** `close-view-protocol` sections 2 and 3: `scissor` and
  `rotate` swallow events today. Fonts, shadows and filled paths do not
  wait for it.
