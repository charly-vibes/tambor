# Tasks: move-app-state-into-app

## 1. Per-app effect registry

- [x] 1.1 Red: `makeApp({ effects: { a, b } })` resolves both effects;
      two apps with different maps do not see each other's effects;
      a duplicate type in one map throws at makeApp with the
      colliding type named.
- [x] 1.2 Green: registry becomes a makeApp-closed map; `defeffect` /
      `lookupEffect` and the module-level Map are deleted; exported
      names removed from barrels.
- [x] 1.3 Red→Green: component effect maps — `hoverEffects`
      (`src/components/hover/hover.ts:197`), `selectEffects`
      (`src/components/select/dropdown.ts:53`),
      `workerEffectEffects` (`src/components/worker_effect/effect.ts`),
      numeric counter (`src/components/numeric/counter.ts:64,71`),
      docs dom, examples/todo, the counter fixture
      (`tests/fixtures/counter/`, conversion promised by
      `separate-library-from-apps` task 2.2) — exported, installed by
      their tests and the gallery/docs apps.
- [x] 1.4 Red→Green: `request-focus` is installed by the mount from
      its own focus surface (no global surface); two mounts on one
      page focus their own surfaces (pin with jsdom).

## 2. Identity-keyed render cache

- [x] 2.1 Red: two components with the same name render their own
      outputs (mirror of probe run2.ts); redefining component A does
      not clear component B's cached renders.
- [x] 2.2 Green: cache becomes `WeakMap<Component, Map<propsKey,
      value>>`; redefinition replaces that component's props map;
      rationale comment added (pure memo carve-out).

## 3. Context-owned settings

- [x] 3.1 Red→Green: label measure comes from the view context
      (`ViewContext.measure`); `configureLabelMeasure` deleted; the
      mount passes the measured font metrics; headless/tests keep the
      corpus unit default.
- [x] 3.2 Red→Green: scheme lives in the mount closure
      (`spa/mount-wire.ts:38` drawnScheme); two mounts track schemes
      independently.
- [x] 3.3 Move `commits.ts:88` collector into the dispatch pass,
      `ref.ts:191` dollarTable into the ops-app, worker id counter
      into the client factory closure, hover instance counter behind
      defineComponent's id source.

## 4. App disposal

- [x] 4.1 Red: `app.dispose()` — a dispatch after dispose changes no
      state, publishes no commit, schedules no repaint; a second
      dispose is a no-op; the scheduling seam is dropped (rAF guard
      today).
- [x] 4.2 Green: implement minimal dispose on the core App; document
      the composition point for add-resource-scopes (mount root scope)
      and the strict-profile upgrade path (throw) owned by
      make-effects-transactional.

## 5. Carve-outs and the lint flip

- [ ] 5.1 Annotate the surviving module-level bindings (WeakMap memos,
      phase timers) with rationale comments; shrink
      `tools/module-state-baseline.json` to exactly those entries.
- [ ] 5.2 Flip the module-state lint to `error`; the
      distribution-packaging module-state requirement is MODIFIED by
      this change's delta (WeakMap memos exempt, hard error).
      Acceptance criterion inherited from `add-architecture-guards`
      task 4.2: the warn-downgrade of baselined sites
      (`tools/module-state-lint.mjs`) is gone, `npx eslint .` reports no
      module-state warnings, any new site is an error, and only the 5.1
      carve-outs are exempt.
- [x] 5.3 Update `tests/effect-dispatch.test.ts`, spa-mount tests and
      every test that called `defeffect` to install effect maps.

## 6. Corpus sync

- [x] 6.1 effect-dispatch delta: MODIFIED `registry_global` (per-app
      map, duplicate rejection, no global function), ADDED app-disposal
      requirement; run `ah sync`, rebind contracts for `p_registry`.
- [x] 6.2 component-model delta: MODIFIED `render_cached` (identity
      key; redefinition clears only that component); `p_cache` scenario
      re-verified with the same VERIFIES link.
- [ ] 6.3 `spk lint openspec/specs` + `spk graph` green.

## 7. Verification

- [ ] 7.1 Full suite green; two-apps-on-one-page jsdom scenario green
      (separate registries, caches, focus).
- [ ] 7.2 `just guards` green with the lint at error and the
      shrunken baseline.
- [ ] 7.3 `ah check`, `openspec validate move-app-state-into-app
      --strict` green.
- [ ] 7.4 Archive: merge both MODIFIED deltas into the corpus — the
      `registry_global` and `render_cached` constraint rows take the
      new text and the `p_registry` / `p_cache` mirror scenarios keep
      their VERIFIES links — until `openspec archive
      move-app-state-into-app` accepts. The validator currently
      refuses both headers ("not found"), the same refusal that has
      already stranded 9 earlier Complete changes; without this task
      the delta never lands.
