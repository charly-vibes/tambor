# Tasks: close-view-protocol

## 1. One node union

- [x] 1.1 Red→Green: move the union home to `src/views/nodes.ts`;
      `views/transforms.ts` and `interop/views.ts` constructors produce
      core-tagged nodes (interop `label`/`vstack` map onto core types;
      `vstack` keeps its interop-specific children handling).
- [x] 1.2 Red→Green: `BubbleNode`/`WrapNode` join the union; the
      todo example's `as unknown as Elem` cast and the textarea's
      `as Elem` casts compile without casts (or become plain args).
- [x] 1.3 `switch-exhaustiveness-check` green across the renderer and
      router on the closed union (a scratch wrapper type added and
      removed fails the switch). Renderer and geometry tables pin the
      union with `satisfies`; the router's wire-table pin is 2.1.

## 2. Exhaustive router

- [x] 2.1 Red: the router table is typed
      `satisfies Record<WrapperTag, Wire>` — adding a wrapper node to
      the union without a wire is a compile error (pin with a
      @ts-expect-error type test); the leaf set is checked the same
      way.
- [x] 2.2 Red→Green: unknown tag behavior per profile — strict throws
      naming the tag; membrane logs and skips (pins
      make-effects-transactional's profile split).
- [x] 2.3 The nine existing wires keep byte-identical behavior
      (event-model suite green unchanged).

## 3. The four wrappers route

- [x] 3.1 Red→Green: `keyed` looks through to its inner node — a
      button under `keyed(1, b)` returns the same intents as bare `b`
      (mirror of probe keyed.ts); nested keyed groups route too.
- [x] 3.2 Red→Green: `scale`/`rotate` inverse-map the event position
      into the child frame — a button under `scale(2, 2, b)` fires
      when the press lands in the scaled frame and not outside it;
      `rotate(θ, b)` pins at 90°.
- [x] 3.3 Red→Green: `scissor` drops position-bearing events outside
      its rect and passes keyboard/global events through; a button
      under scissor fires inside and stays inert outside.
- [x] 3.4 ui-mobile touch suites green (they exercise hit-testing
      around transforms).

## 4. Typed core API

- [x] 4.1 Red→Green: `makeApp<S, E extends EffectMap>` — handlers and
      views are `S`-typed; `app.dispatch` accepts only members of the
      app's effect union; builtin effects carry typed paths.
- [x] 4.2 Red→Green: negative type pins (@ts-expect-error) —
      misspelled effect type, wrong effect payload, unknown node tag
      in a typed view, wrong value through a `Path<S, number>`;
      positive pins for `on(type, fn)` inference (corpus
      `intercept_typed`).
- [x] 4.3 Red→Green: typed path builders (`key`, `nth`, `filter`,
      compose) with the corpus navigator table's inferred types
      (`navigator_types` row) — port the useful `Path<S,T>` machinery
      from src/typing into `effects/paths.ts`.
- [x] 4.4 Delete `src/typing/`; migrate its test importers
      (`tests/typing-strict.test.ts` etc.) to the core barrels; grep
      confirms zero references remain.

## 5. Corpus sync

- [x] 5.1 event-model delta applied: MODIFIED `coords_translated`
      (generalized to the transform family), ADDED keyed look-through,
      transform inverse-map, scissor input clip, exhaustive router;
      new properties + mirror scenarios wired (`ah sync`).
- [x] 5.2 typing-model delta applied: ADDED "typed surface is the core
      API"; verify `dispatch_checked`/`effect_union` scenarios now run
      against the real core (they were quarantine-prone —
      `p_strict`/`p_typescript` flake ruling noted; tests must be
      deterministic after the delete).
- [x] 5.3 `spk lint openspec/specs && spk graph openspec/specs` green.
- [x] 5.4 Archive: merge the MODIFIED `coords_translated` delta (new
      constraint-row text) and the three ADDED requirements into
      `openspec/specs/event-model/spec.md` (property rows + mirror
      scenarios with VERIFIES links where they re-verify corpus
      properties) until `openspec archive close-view-protocol`
      accepts.
      typing-model half done (requirement and contracts in the main
      spec); the event-model half is open.

## 6. Verification

- [x] 6.1 Full suite green; probes re-run: keyed/wrappers probes now
      return `[["clicked"]]` in all four wrappers.
- [x] 6.2 Type-test CI job (expectTypeOf + ts-expect-error pins)
      green; a deliberately broken pin fails it (negative check once).
- [x] 6.3 `ah check`, `openspec validate close-view-protocol --strict`
      green.
