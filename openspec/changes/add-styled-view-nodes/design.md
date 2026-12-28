# Design: add-styled-view-nodes

## Ground truth

- `Node` is one closed union (`src/views/nodes.ts`); `ORIGINS`, `SIZES`,
  `CHILDREN`, `REBUILDERS` and both painter tables `satisfies` it.
- `Font { size }` already exists in `src/render/backend.ts` and every
  `measureText` takes it, but `label` cannot carry one and `MeasureFn`
  takes only the text.
- The canvas backend rasterizes in software (`Painter`, `PixelSink`):
  pixels are overwritten, text is a per-cell pattern, clips are device
  rects. It cannot read CSS.
- `rotate` turns about the current origin; its bounds are the far corner
  of the turned child box, floored at 0.

## Decisions

### D1. Fields on existing nodes, no new node types

Each prototype node is an existing node plus one attribute. A second text
or rectangle node would give two ways to write the same view and a row in
every table, painter and the router. Rejected: the prototype's five
nodes. Fields are absent when unused, so existing trees are unchanged and
`makeNode`, `setWidth` and `setHeight` keep them by spreading the node.

### D2. Typed values only

```ts
interface Font { readonly size: number; readonly weight?: number; readonly family?: string }
interface Shadow { readonly x: number; readonly y: number; readonly blur: number; readonly color: Color }
```

`size` and offsets are view units, `weight` is 1 to 1000, `family` is a
family name or comma-separated list (valid in both CSS `font-family` and
canvas `font`), `radius` is a number clamped to half the shorter side.
An omitted weight or family means the host's. A circle is a radius of
half the side; there are no `"50%"` strings.

`Font` moves to `src/label.ts`, the bottom layer, and its importers and
barrels move with it. `MeasureFn` and `LabelMeasure` become
`(text, font?) => Vec2`; existing one-argument measures stay assignable.

### D3. Paint stays inherited

`fontLabel` has no ink and `rounded-rectangle` has no fill or border:
`with-color`, `with-style` and `with-stroke-width` already say those.
A box with a different border color is two stacked rectangles, as
`checkboxDraw` does. Only the shadow color is on the node, because the
inherited ink is taken by the fill.

### D4. The DOM box paints itself

`with-color` normally paints its own wrapper, which is square. When the
wrapper holds a rounded or shadowed rectangle or a filled path, it must
paint nothing and hand the ink down, the path `holdsTransform` and
`boxInk` already take for transforms. Extend that predicate.

### D5. Canvas draws every field it can

| node | canvas | text backend |
|------|--------|--------------|
| `label` with `font` | pattern text filling the measured box (cell width = width / length, cell height = height); weight and family are not visible | characters, font ignored |
| `rounded-rectangle` | fills and strokes the rounded outline | unchanged |
| with `shadow` | when filled, the outline offset by `(x, y)` in the shadow color, painted before the box; blur ignored | ignored |
| `path` with `filled` | fills the closed polygon; `stroke` mode strokes it closed | unchanged |
| `scissor` with `radius` | rounded clip under translate and scale; under rotation, the bounding rect as today | rect clip |
| `rotate` with `pivot` | translate, rotate, translate back | same matrix |

Requiring canvas to match per pixel would mean a blur, a font rasterizer
and compositing in a raster that exists to be deterministic. Allowing
DOM-only nodes would break `backends_swappable`. Geometry parity is the
line: bounds, placement, paint order and hit-testing match.

A shadow belongs to the fill: a stroke-only box casts none on any
backend, so canvas never shades the inside of an outline.

### D6. Geometry

- A shadow is outside bounds and is never hit, as with CSS `box-shadow`.
- A filled path has the bounds of the same stroked path.
- `rounded-rectangle` and a rounded `scissor` keep their rect bounds.
- A pivoted `rotate` turns the four corners of its children's box about
  the pivot and takes the maximum on each axis, floored at 0. With pivot
  `[0, 0]` this is today's formula.
- The pivot is explicit. `rotateAbout` cannot call `bounds` to find the
  centre without a cycle from `transforms.ts` to `geometry.ts`.

### D7. Router and group index

No new tag, so the wire table and leaf set do not change. A rounded
`scissor` extends the rect test from `close-view-protocol` to the
outline. A pivoted `rotate` inverse-maps about the pivot. `reach()` in
`group-index.ts` must count turned content at negative coordinates, or a
group of 64 or more children skips a hit the linear walk finds.

### D8. DOM emission

- label: `font-size`, `font-weight`, `font-family`; `line-height: 1` stays.
  The size overrides the `cellScale` 1px clamp, so it stays in view units.
- box: `border-radius`, `box-shadow`.
- filled path: the SVG path with `fill` set through `style`.
- rounded scissor: `clip-path: path(...)`, which works on the zero-sized
  wrapper box as the current `polygon` does.
- pivoted rotate: `transform-origin` at the pivot.

`domMeasure` measures a label's own font and restores the host spec for
labels without one.

## Risks

- A handler outside a pivoted rotate is gated by floored bounds and
  cannot be hit where content turns negative. Put handlers inside.
- Under the unit measure, `size` scales cells, so a text-backend label
  with a font reports wider bounds than the characters it draws.
- A face that loads after mount leaves stale measured bounds.
