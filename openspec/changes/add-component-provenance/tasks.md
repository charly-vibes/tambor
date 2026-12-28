# Tasks: add-component-provenance

Each item is red first, then green.

## 1. Recording

- [ ] 1.1 `src/provenance.ts` (bottom-layer table: read a node's chain,
      claim a node, carry to a rebuilt node); add it to the bottom layer
      in `.dependency-cruiser.cjs` and its `WeakMap` to
      `tools/module-state-baseline.json`.
- [ ] 1.2 `render` copies the resolved root and claims the copy with
      `[own, ...chainOf(original)]`; `Provenance` type in
      `model/component.ts`. Tests: record fields, one record per miss
      and reuse on a hit, shared constant across two components,
      pass-through chain, nil root, uncacheable render, frozenness
      preserved, `button` root keeps its captured measure.
- [ ] 1.3 `setWidth`, `setHeight`, `makeNode` carry the chain; a layout
      helper over rendered components keeps it.

## 2. Hit test

- [ ] 2.1 `src/events/hit.ts`: `hitTest(view, pos)` with the per-tag
      table pinned by `satisfies`. Tests: nested components (todo list →
      row → checkbox), topmost sibling, translate/scale/rotate/scissor/
      keyed frames, handler-over-spacer fallback, miss returns `null`,
      view without components returns an empty chain, no handler is
      called.
- [ ] 2.2 A cached child under two parents reports each parent's chain.

## 3. Surface and cost

- [ ] 3.1 Export `hitTest`, `Hit` and `Provenance` from `src/core.ts`;
      update `tests/surface-snapshot.test.ts` and
      `tools/pack-allowlist.txt`; re-record the gzip baseline in
      `tests/spa-delivery.test.ts` if the render path moves it.
- [ ] 3.2 Micro-benchmark a small component's render miss before and
      after (`clearRenderCache` each iteration): at most 10% over, and a
      hit allocates nothing.

## 4. Corpus

- [ ] 4.1 Add `openspec/specs/component-provenance/spec.md` with the
      delta's requirements and their contracts under `.espectacular/`;
      `spk lint openspec/specs` and `ah check` pass.
- [ ] 4.2 `openspec validate add-component-provenance --strict
      --no-interactive` passes.
