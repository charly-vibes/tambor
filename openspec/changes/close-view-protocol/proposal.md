# Close the view protocol

## Why

The node vocabulary is open at exactly the wrong boundary. The event
router dispatches through a string-keyed `WIRES` table
(`src/events/dispatch.ts:120-130`) whose fallback returns `[]`
SILENTLY for any unknown tag (`src/events/dispatch.ts:82-84`,
"leaves ... produce no intents"). Four wrapper node types are not in
the table and therefore swallow every event:

- probe `/tmp/tambor-r5/keyed.ts` (re-executed): a working button
  returns `[["clicked"]]` bare, and `[]` inside `keyed` — handlers
  under `keyed` never fire (the todo-row pattern).
- probe `/tmp/tambor-r5/wrappers.ts` (re-executed): `[]` for
  `scale`, `rotate` and `scissor` as well — latent today only because
  no app view uses them (`src/render/primitives.ts:134-149` define
  them; canvas painters draw them at
  `src/render/canvas-painters.ts:106-120`).

The vocabulary itself is split across three modules in three layers
(`src/views/nodes.ts`, `src/render/primitives.ts`,
`src/interop/views.ts`), and the event layer's own node types
(`BubbleNode`, `WrapNode`) are not part of `Elem` at all — the flagship
example casts (`src/examples/todo/todo.ts:197`
`as unknown as Elem`; `src/events/bubble.ts:78`).

Meanwhile the typing-model corpus already SPECIFIES the typed API
(`effect_union`, `dispatch_checked`, `component_generic`,
`typed_path`, ...) — the implementation answer, `src/typing/`, is a
385-LOC side module with zero importers in `src` whose dispatch writes
into a throwaway app and crashes on the single-effect form (probe
`/tmp/tambor-eval-core/run.ts`: "effect is not iterable"). The typed
layer must BE the core, not a parallel one.

## What Changes

- One closed Node union in the views layer: views vocabulary +
  `views/transforms.ts` (post separate-library-from-apps) + interop's
  `label`/`vstack` + the event layer's `BubbleNode`/`WrapNode` — one
  discriminated union keyed by `type` (the corpus `node_union`
  constraint, finally true for every node). Interop's nodes map onto
  the core vocabulary (its `label`/`vstack` become constructors over
  core node types) so the interop adapter does not carry a second
  vocabulary.
- Exhaustive router: `WIRES` becomes a table `satisfies
  Record<WrapperTag, Wire>` over the union's wrapper types plus an
  explicit leaf set; the silent fallback is deleted. Under the strict
  profile an unknown tag throws; under membrane it is logged and
  skipped (profile landed by make-effects-transactional).
- The four swallowed wrappers route correctly, keeping membrane
  fidelity where the corpus speaks: `keyed` looks through to its inner
  node (the renderer already does — `keyedInner`,
  `src/views/nodes.ts:305`); `translate` semantics extend to
  `scale`/`rotate` by inverse-mapping the event position into the
  child frame (`local_pos_passed` / `coords_translated` generalized);
  `scissor` clips pointer events to its rect (outside → no intents,
  mirroring `outside_bounds_nil`).
- Typed core API: `makeApp<S, E extends EffectMap>` with a
  discriminated `Effect` union, typed handlers, and typed path
  builders (`key`, `nth`, `filter`, compose) — the typing-model
  constraints implemented on the core dispatcher. `src/typing/` is
  DELETED (clean cutover; its useful pieces — `Path<S,T>`,
  `EffectMap` merging — move into the core modules they type).
- I2 guards land with the change: `@ts-expect-error` type tests for a
  misspelled effect type, a wrong payload, and an unknown node tag;
  the exhaustiveness `satisfies` check; `switch-exhaustiveness-check`
  (already in eslint) covers the renderer's union switches.

## Non-goals

- No new node types beyond the merge (no shape/tree primitives); no
  layout changes; no renderer changes beyond the union import path.
- No changes to event ordering, bubbling, or the pointer rules
  (`pointer_first_match`, `key_concat`, `global_move_all`) — only what
  the four wrappers and the fallback return.
- No effect-model changes (make-effects-transactional owns them); the
  typed `Effect` union typed by this change composes with the
  data-out signature landed there.
- No public export-map change (consolidate-public-surface) and no
  docs rewrite; the guides' updates ride that change.
- No deprecation of the untyped entry points in this change — the
  typed core exists beside them until consolidate-public-surface
  makes it the only documented surface.

## Impact

- Affected specs: `event-model` (MODIFIED: `coords_translated`
  generalized wording; ADDED: keyed look-through, transform
  inverse-mapping, scissor clipping, exhaustive router with strict
  throw), `typing-model` (ADDED: typed surface is the core API;
  `strict_compiler`/`type_tests_in_ci` unchanged and now enforced by
  the new type tests), `view-model` (unchanged constraints; the union
  home moves), `interop-model` (its `string_tags`/`plain_data_api`
  rows unaffected; node vocabulary mapping noted in prose).
- Affected code: `src/views/nodes.ts` (union home),
  `src/views/transforms.ts`, `src/interop/views.ts`,
  `src/events/{dispatch,bubble}.ts`, `src/effects/dispatch.ts`
  (generics), `src/effects/paths*.ts` (typed builders),
  `src/typing/` (deleted), `src/render/*` union imports,
  `tests/typing-strict.test.ts` (+ new type-test files).
- Affected tests: new router tests (keyed/scale/rotate/scissor
  routing + unknown tag), type tests (negative pins); existing
  event/view suites stay green.
- Dependencies: `make-effects-transactional` (profile),
  `separate-library-from-apps` (transforms location).
- Risk: inverse-mapping rotate is trig on the hot path — hit-testing
  is per-event, not per-frame; scissor clipping changes behavior for
  any view that today (accidentally) receives events outside the clip
  — the corpus has no row depending on that, and ui-mobile touch tests
  pin the change.
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
