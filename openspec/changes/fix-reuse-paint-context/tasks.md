# Tasks: fix-reuse-paint-context

## 1. Pins (new tests/reuse-paint-context.test.ts)

- [ ] 1.1 Red: colour change under a stable child. Draw
      `withColor(red, [A])`, then under a `known` frame hint
      `withColor(blue, [A])` with the same `A = label(..)`. Assert the
      span's `color` is the blue ink (today it is
      `rgba(255, 0, 0, 1)`, probe2 T1).
- [ ] 1.2 Red: the same pin for `with-style` (a stable `rectangle`
      child flips from fill to stroke: border present, no background)
      and `with-stroke-width` (a stable `path` child: `stroke-width`
      attribute follows the new width).
- [ ] 1.3 Red→Green (regression guard): unchanged context still
      reuses. Draw `withColor(red, [A])` twice under a `known` hint
      with a fresh wrapper and the same `A`. The span element reference
      is identical across frames and its `color` is red.
- [ ] 1.4 Red: keyed move under a changed context. Keyed rows
      `[k1, k2, k3]` under `withColor(red, ..)`, then `[k3, k1, k2]`
      under `withColor(blue, ..)` with identity-stable rows. Every row
      paints blue, the childList order equals the view order, and no
      orphaned red elements remain in the container.
- [ ] 1.5 Red→Green: keyed move under an unchanged context still
      splices (row element references survive the reorder), so the
      existing keyed contract is not weakened.

## 2. Implementation

- [ ] 2.1 Green: move `style`, `stroke`, `strokeWidth`, `ink` (with
      their comments) from `BuildCtx` (src/render/dom-painters.ts:88-105)
      to `ReuseCtx` (src/render/dom-reuse.ts:51-70). Declare
      `PaintContext` in dom-reuse.ts and initialise `ink` beside the
      other three in the ctx at src/render/dom.ts:327-342.
- [ ] 2.2 Green: `BuiltRange` gains `readonly paint: PaintContext`.
      `recordRange` (src/render/dom-reuse.ts:172-185) snapshots the
      current context once per fresh range, and both ranges for a
      keyed wrapper share it.
- [ ] 2.3 Green: the positional splice
      (src/render/dom-reuse.ts:147-156) and `spliceKeyed`
      (src/render/dom-reuse.ts:195-208) additionally require
      `samePaint(range.paint, ctx)`. A mismatch is a miss and falls
      through to the fresh build.
- [ ] 2.4 Correct the dom-reuse.ts header
      (src/render/dom-reuse.ts:10-20) and the `buildChildWithReuse`
      comment: the reuse key is Elem identity plus inherited paint
      context, and "stale output impossible" is claimed only with
      that qualifier.

## 3. Spec mirror

- [ ] 3.1 Mirror the new requirement's scenario headings under
      `.espectacular/changes/fix-reuse-paint-context/app-runtime-invalidation/`
      (convention of .espectacular/changes/add-runtime-invalidation/),
      each linked to its §1 test by `--testNamePattern`.

## 4. Verification

- [ ] 4.1 Existing reuse and keyed suites stay green unchanged:
      tests/runtime-invalidation-render.test.ts,
      tests/keyed-reconciliation-render.test.ts,
      tests/keyed-reconciliation-flip.test.ts,
      tests/keyed-reconciliation.test.ts.
- [ ] 4.2 Rerun `/tmp/tambor-eval-renderperf/probe2.ts`. T1 `known`
      prints the blue ink and matches the `unknown` control's
      rebuilt colour for the same input.
- [ ] 4.3 `ah check` and `openspec validate fix-reuse-paint-context
      --strict` green.
- [ ] 4.4 Archive only after `add-runtime-invalidation` and then
      `add-keyed-dom-reconciliation` are archived (the
      `app-runtime-invalidation` capability spec must exist).
- [ ] 4.5 Invariant guards: none of I1–I6 is targeted. The change
      adds no module-level state (I1) and no import edge;
      dom-reuse.ts still does not import dom-painters.ts (I6).
