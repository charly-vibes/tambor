# Fix reuse paint context

## Why

DOM per-child identity reuse splices a previous frame's elements on
Elem identity and position alone. It ignores the paint state the child
inherits from its ancestors. When an ancestor `with-color`,
`with-style` or `with-stroke-width` changes around an identity-stable
child, a `known` ChangeSet frame reuses the old elements, which still
carry the old ink.

- The positional splice checks only `reusePrev.get(child)`, the
  index and `reuseUsed` (src/render/dom-reuse.ts:147-156). The keyed
  splice checks only `reusePrev.get(keyedPrevInner)` and `reuseUsed`
  (src/render/dom-reuse.ts:195-208). `BuiltRange` records only
  `{ index, els }` (src/render/dom-reuse.ts:88-91;
  src/render/dom-reuse.ts:181).
- Inherited paint state is threaded through the mutable build context
  in four fields: `style`, `stroke`, `strokeWidth`, `ink`
  (src/render/dom-painters.ts:93-105). The wrappers set them for their
  subtree (src/render/dom-painters.ts:228, 272-273, 297), and leaf
  builders read them into element styles and attributes: span
  `color` (src/render/dom-painters.ts:146-148), rectangle
  background/border (src/render/dom-painters.ts:199-206), svg
  `stroke`/`stroke-width` (src/render/dom-painters-svg.ts:52-53). A
  spliced range does not run those builders again.
- The header says the opposite: "identity is the only reuse key;
  stale output impossible" (src/render/dom-reuse.ts:14-15).
- Probe `/tmp/tambor-eval-renderperf/probe2.ts` T1 draws
  `withColor([1,0,0], [A])` and then, under a `known` hint,
  `withColor([0,0,1], [A])` with the same label `A`. The array child
  takes the `buildArrayChildren` → `buildChildWithReuse` path. Rerun
  on 2026-12-14 (`node --experimental-strip-types probe2.ts`):

  ```
  T1 known: span color rgba(255, 0, 0, 1)
  T1 unknown(control): span color rgba(0, 255, 0, 1)
  ```

  The `known` frame paints the old red where blue was drawn. The
  `unknown` control rebuilds because the reuse gate is closed
  (src/render/dom.ts:203-204, 334-336) and paints the correct green.

Memo-stable children are exactly what the render cache and
`components-memo` exist to produce, so the trigger is ordinary use:
re-colour a container whose content did not change. The wrong colour
stays until some later frame rebuilds that position.

## What Changes

- Identity reuse SHALL match only when the inherited paint context at
  the splice point (`ink`, `stroke`, `style`, `strokeWidth`) equals
  the context the reused range was built under. This applies to both
  the positional splice and the keyed splice. On a mismatch the child
  falls through to a fresh build, the same path as any other miss.
- Each `BuiltRange` records the paint context it was built under. The
  four inherited fields move from `BuildCtx` (dom-painters.ts) to
  `ReuseCtx` (dom-reuse.ts) so the reuse module can read them without
  importing the painters. This keeps the split acyclic, a constraint
  stated at src/render/dom-reuse.ts:236-237.
- The dom-reuse.ts header is corrected: the reuse key is Elem identity
  plus inherited paint context.
- New capability-level requirement under `app-runtime-invalidation`.

## Non-goals

- No signals, no automatic dependency tracking, no mutable reactive
  state, no virtual DOM as a public abstraction, no JSX requirement,
  no implicit effects (the roadmap's NOT-copy list).
- No structural or deep equality of Elems. Identity remains the only
  child key, and the paint context is a guard on the match.
- No in-place re-skinning of a reused subtree (see design.md).
- No change to the whole-view short-circuit
  (src/render/dom.ts:224-237). An identity-equal root view derives an
  identical paint context, and the ambient scheme is already part of
  its condition. Token inks are emitted as scheme-independent `var()`
  (src/ui/ambient-theme.ts:171-183), so the scheme is not paint context.
- No change to the canvas or text backends, which do not reuse.

## Impact

- Affected specs: `app-runtime-invalidation` (ADDED requirement
  "Per-child reuse requires an equal inherited paint context"). It
  narrows the existing "Per-child identity reuse" requirement
  (openspec/changes/add-runtime-invalidation/specs/app-runtime-invalidation/spec.md:114-146):
  an identity match at the same position becomes necessary but not
  sufficient. That requirement's scenarios still hold as written.
- Affected code: `src/render/dom-reuse.ts` (ReuseCtx paint fields,
  BuiltRange paint snapshot, match guard in `buildChildWithReuse` and
  `spliceKeyed`, `recordRange`, header);
  `src/render/dom-painters.ts` (BuildCtx drops the four fields it now
  inherits); `src/render/dom.ts` (ctx initialisation at
  src/render/dom.ts:327-342). `BuiltRange` is internal: it is
  re-exported at src/render/dom-painters.ts:38 and consumed only by
  src/render/dom.ts.
- Affected tests: new `tests/reuse-paint-context.test.ts`. The two
  neighbouring render test files are close to the 400-line gate
  (tests/runtime-invalidation-render.test.ts 316 lines,
  tests/keyed-reconciliation-render.test.ts 362). Existing reuse and
  keyed tests stay green unchanged.
- Dependencies: `app-runtime-invalidation` exists only in the
  unarchived changes `add-runtime-invalidation` and
  `add-keyed-dom-reconciliation`, which have no
  `openspec/specs/app-runtime-invalidation/`. Both MUST be archived
  first, in that order, before this change archives. Archiving this
  change alone would create a capability spec holding only this
  requirement. Code-wise the change is independent of the other
  reliability changes (`add-architecture-guards` through
  `consolidate-public-surface`).
- Risk: a keyed row under a re-coloured container now rebuilds instead
  of moving, so a focused element in that row loses focus for that
  frame (see design.md). Extra rebuilds happen only on frames where
  an ancestor's paint parameters actually changed.
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
