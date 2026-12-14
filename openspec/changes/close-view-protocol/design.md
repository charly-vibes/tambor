# Design: close-view-protocol

## Ground truth (verified against the worktree)

- Router: `WIRES` has nine entries (translate, with-color, with-style,
  with-stroke-width, checkbox, handler, button, bubble, wrap);
  `dispatch` returns `[]` for `wire === undefined`
  (`src/events/dispatch.ts:78-86`), commented "leaves ... produce no
  intents". `keyed`, `scale`, `rotate`, `scissor` are absent — probes
  re-executed return `[]` for all four around a live button.
- The renderer already looks through `keyed` (`keyedInner`,
  `src/views/nodes.ts:305`; `isKeyed` imports in
  `src/render/dom.ts:34`) — the asymmetry (renderer looks through,
  router does not) is the todo-row bug.
- Node vocabularies: `views/nodes.ts` (label, group, translate,
  with-*, checkbox, button, keyed, ...), `render/primitives.ts`
  (arc, path, rotate, scale, scissor, ...), `interop/views.ts`
  (`label`, `vstack` with their own `type: "vstack"` tag,
  `src/interop/views.ts:26`). Event nodes: `BubbleNode`/`WrapNode`
  (`src/events/bubble.ts`) are structurally separate; consumers cast
  (`src/examples/todo/todo.ts:197`).
- `src/typing/` (component.ts, context.ts, effects.ts, handlers.ts,
  path.ts; 385 LOC): no importers in src; its `dispatch` creates a
  throwaway app per call and mis-detects the single-effect form
  (`Array.isArray` on a tuple; probe "effect is not iterable").
- typing-model corpus rows already specify the intended typed API
  (effect_union: "applications register custom effects by extending an
  EffectMap interface"; dispatch_checked: "rejects an unregistered
  effect type or wrong argument types at compile time").
- eslint already carries `switch-exhaustiveness-check`
  (`eslint.config.js`) — the renderer's union switches are covered
  once the union is closed.

## Decisions

- **D1 The union lives in views; everything else imports it.** Views
  is below render/components/ui in the layer model; the event layer
  importing the union keeps its nodes type-safe without owning a
  vocabulary. Rejected: a new `src/nodes/` module (a fourth home for
  the same concept).
- **D2 Router exhaustiveness by type, not convention.**
  `const WIRES = { ... } satisfies Record<WrapperTag, Wire>` where
  `WrapperTag` is derived from the union — adding a wrapper node type
  without a wire FAILS TO COMPILE. The leaf set is an explicit
  `LEAF_TAGS` list checked against the union the same way, so a new
  leaf cannot accidentally become a silent no-op wrapper. The
  runtime fallback (unknown string tag) throws under strict — that
  path is for data from hosts/files, not for typed construction.
- **D3 Transforms inverse-map; scissor clips.** `scale(sx, sy)` and
  `rotate(θ)` route by mapping `event.pos` into the child frame
  (inverse transform) — the direct generalization of
  `coords_translated`. `scissor(x, y, w, h)` drops pointer events
  outside the rect (mirrors `outside_bounds_nil`); keyboard/global
  events pass through (scissor is a draw clip, not an input gate —
  clipping only position-bearing events keeps `key_concat` and
  `global_move_all` intact). Membrane has no scale/rotate/scissor hit
  -test rows to preserve, so this is specified fresh in the delta.
- **D4 `keyed` looks through.** The router unwraps to the inner node
  (same rule the renderer uses), preserving the key only for the
  renderer. Keys stay non-semantic to events — a handler inside a
  keyed row fires exactly as the same node unkeyed.
- **D5 Typed core by generics on the existing dispatcher, not the
  src/typing facade.** `makeApp<S, E extends EffectMap>`: handlers and
  views get `S`; `app.dispatch` accepts only `Effect<E>` (builtins
  typed by path, customs from `E`); `on(type, fn)` infers from `E`
  (the corpus `intercept_typed` row). `src/typing`'s useful types move
  into `effects/dispatch.ts` / `effects/paths.ts`; the module is then
  deleted. Rejected: keeping src/typing as the typed entry (a second
  dispatch loop was its original sin).

## Risks / Trade-offs

- Closing the union surfaces casts (`as unknown as Elem`) as compile
  errors in examples/docs — they get fixed here; pretender's
  complexity gate watches the touched files.
- Host data (gallery demos constructing views from meta.json) may
  carry tags outside the union — those go through the strict-throw
  path and must be validated at the boundary; the gallery constructs
  from typed constructors today (verified: `spa/gallery.ts` builds via
  example modules).
- Inverse rotate cost is two trig ops per pointer event on transformed
  subtrees only; negligible vs the derive pass.

## Migration

- Consumer code constructing nodes via the three vocabularies keeps
  working (constructors keep names/signatures; `vstack`/interop
  `label` now produce core-tagged nodes). Router behavior changes only
  for the four previously-dead wrappers and unknown tags — the exact
  bugs being fixed. `src/typing` imports (none in src; test-only)
  migrate to the core barrels.
