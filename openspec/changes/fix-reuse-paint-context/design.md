## Ground truth (verified against the worktree)

- Inherited draw state is four mutable fields on `BuildCtx`: `style`,
  `stroke`, `strokeWidth`, `ink` (src/render/dom-painters.ts:93-105).
  `buildWithStyle` sets `style` (src/render/dom-painters.ts:227-237),
  `buildWrapperWithColor` sets `stroke` and `ink`
  (src/render/dom-painters.ts:256-291), and
  `buildWrapperWithStrokeWidth` sets `strokeWidth`
  (src/render/dom-painters.ts:295-307). Each wrapper restores the
  field after its subtree. `rotate`, `scale` and `scissor` route
  through `buildWrapperWithColor` (src/render/dom.ts BUILDERS).
- No other inherited draw state is involved. `fills` is a per-build
  work queue (src/render/dom-fill.ts:120-122). `keyedPath` and
  `keyedEnterIndex` are reuse scoping. `make`, the `cellScale` clamp
  and `measure` are fixed for the backend's lifetime
  (src/render/dom.ts:143-158). Position is carried by the enclosing
  translate element, so a spliced range inherits it through the DOM.
  The ambient scheme is not baked into elements: token inks are
  emitted as `var()` (src/ui/ambient-theme.ts:171-183).
- `ReuseCtx` lives in dom-reuse.ts (src/render/dom-reuse.ts:51-70),
  and `BuildCtx extends ReuseCtx` (src/render/dom-painters.ts:88).
  dom-reuse.ts does not import the painters, to keep the split acyclic
  (src/render/dom-reuse.ts:236-237).
- Splice points: positional (src/render/dom-reuse.ts:147-156) and
  keyed `spliceKeyed` (src/render/dom-reuse.ts:195-208). Ranges are
  recorded at src/render/dom-reuse.ts:155 (positional re-record),
  :181 (`recordRange`) and the keyed re-record inside `spliceKeyed`.

## Decisions

### D1. Snapshot the paint context in BuiltRange and compare at the splice point

`BuiltRange` gains `paint: PaintContext`, a frozen
`{ ink, stroke, style, strokeWidth }` captured when the range is first
built. A splice (positional or keyed) is allowed only when every field
equals the current ctx field (`===`). Re-recording a spliced range
keeps its snapshot, which is still accurate because the elements were
not rebuilt.

A comparison at the child's splice point covers the whole subtree.
Every wrapper inside the reused subtree derives its own context
deterministically from the inherited context and the (identical)
Elem, so equal input context gives an equal subtree.

Alternatives rejected:
- Fold the context into the map key (a WeakMap per context string, or
  `Map<string, WeakMap>`). This adds allocation and string building
  per child per frame, and spreads the reuse lookup across several
  maps. The snapshot compares four primitives per candidate.
- Disable reuse under any paint wrapper. This would throw away the
  streaming-append win for any list wrapped in `with-color`, which
  covers every themed list (src/components/select/list.ts:100-103,
  src/docs/page.ts:39).
- Re-skin the reused subtree in place (walk it and rewrite `color`,
  `background`, `border`, `stroke`). This duplicates every leaf
  painter's paint logic in a second code path, which would have to
  stay in sync with dom-painters.ts and dom-painters-svg.ts forever.
  That is not boring, and drift would bring back exactly this bug.

### D2. The paint fields move from BuildCtx to ReuseCtx

The reuse module has to read them, and it must not import
dom-painters.ts. The four field declarations, with their comments, move
to `ReuseCtx`, and `BuildCtx` inherits them. `PaintContext` is
declared in dom-reuse.ts. Rejected: a `paintKey()` callback on
ReuseCtx, an indirection with one implementation that hides four
plain reads.

### D3. A keyed mismatch falls through to the existing miss path

`spliceKeyed` returns `undefined` on a paint mismatch, as it does for
any other keyed miss (src/render/dom-reuse.ts:200-203). The positional
check then also misses and the child builds fresh. The keyed
container box itself is still kept (src/render/dom-reuse.ts:243-249):
the box carries no paint, only position. The orphan sweep and order
pass (src/render/dom-reuse.ts:270-293) then place the fresh range in
view order.

## Risks / Trade-offs

- Focus loss under a re-coloured keyed container. Keyed splicing keeps
  focus by moving elements rather than re-creating them
  (add-keyed-dom-reconciliation §5.1; tests/e2e/keyed-focus.spec.ts).
  A row whose inherited paint context changed is rebuilt, so a focused
  element in it loses focus on that frame. Correct colour wins over
  retained focus: a stale ink is a silent wrong render, and focus loss
  is visible and recoverable. Common focus churn (insert/remove rows
  above) does not change ancestor paint, so §5.1's proof is
  unaffected.
- Cost: one four-field comparison per splice candidate, and one small
  frozen object per fresh range build. Nothing extra on frames whose
  paint context is unchanged beyond the comparison.

## Migration

None. `BuiltRange`, `ReuseCtx` and `BuildCtx` are internal to
src/render (consumers: src/render/dom.ts and the dom-painters.ts
re-export at :38). Rendering output changes only where it was stale.
