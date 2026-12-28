# Tasks: add-styled-view-nodes

Each task starts with a failing test.

## 1. Fonts

- [ ] 1.1 `Font` in `src/label.ts`; `MeasureFn` and `LabelMeasure` take
      it; `fontLabel(text, font, measure?)`; `SIZES.label` passes the
      font, so bounds follow it. `makeNode` round-trips.
- [ ] 1.2 `wrapText` and `fittedLabels` take an optional font.
- [ ] 1.3 `domMeasure` measures the label's font and leaves the host
      spec in place for plain labels.
- [ ] 1.4 DOM label emits size, weight and family; canvas fills the
      measured box; text backend output is unchanged.
- [ ] 1.5 `inspectView` reports `font` on a label that has one.

## 2. Boxes and filled paths

- [ ] 2.1 `Shadow` and the `shadow` option of `roundedRectangle`; bounds
      are unchanged by it.
- [ ] 2.2 `polygon(...points)`, a `path` with `filled: true`.
- [ ] 2.3 Canvas: rounded fill, shadow under a filled box, filled
      polygon in the three style modes. Re-pin only the corner pixels
      the rounded fill changes.
- [ ] 2.4 DOM: rounded and shadowed boxes and filled paths take the
      `with-color` ink on their own element; the wrapper paints nothing.

## 3. Clip and tilt

- [ ] 3.1 `roundedScissor`; canvas and DOM clip to the rounded outline.
- [ ] 3.2 `rotateAbout`; bounds, DOM, canvas and text backends.

## 4. Router (after close-view-protocol 3.2 and 3.3)

- [ ] 4.1 A press in a clipped-off corner returns no intents.
- [ ] 4.2 A press on a button under `rotateAbout` fires where the button
      is drawn and not where it was before turning.
- [ ] 4.3 `group-index.ts`: indexed and linear delivery agree for turned
      content at negative coordinates.

## 5. Surface and specs

- [ ] 5.1 Export the constructors and types beside the existing ones;
      update the surface snapshot, and the pack allowlist and
      module-state baseline if touched files require it.
- [ ] 5.2 Add `.espectacular/` contracts for the new scenarios; merge the
      deltas into `openspec/specs/` with properties at archive.
