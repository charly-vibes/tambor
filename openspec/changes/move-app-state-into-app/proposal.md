# Move app state into the App

## Why

The dispatcher's effect registry is a module-level global keyed by bare
strings (`src/effects/dispatch.ts:75`, `registry.set` in
`defeffect:78-81`), so:

- A later registration silently overwrites an earlier one — `select`
  (`src/components/select/dropdown.ts:53`), `toggle`
  (`src/components/hover/hover.ts:197`), the counter demo effects
  (`src/effects/dispatch.ts:89-96`) and the focus effect
  (`src/spa/focus.ts`) all share one namespace with no collision
  signal. Membrane gets namespacing from namespaced keywords; the TS
  port lost it.
- Two apps on one page share one registry, one render cache keyed by
  component NAME (`src/model/component-cache.ts:67,104` — two
  components named `Row` return each other's renders; probe
  `/tmp/tambor-eval-core/run2.ts`: "render A: A:1 render B: A:1"), one
  focus surface (`src/spa/focus.ts:36-37`), one measure override
  (`src/views/nodes.ts:161`), one scheme (`src/spa/mount-wire.ts:38`).
- Any `defineComponent` call clears EVERY component's cache
  (`src/model/component.ts:154`).
- There is no `dispose` on the core App (grep over
  `src/effects/dispatch.ts`: no dispose/unmount/destroy; only the SPA
  mount has `unmount()`), so an app cannot close its loop.

The interop seam already proves the right shape: per-app
`makeRegistry` (`src/interop/seam.ts:27`). This change makes that the
only shape. It is the I1 flip: the module-state lint ratchet from
`add-architecture-guards` becomes a hard error.

## What Changes

- Per-app effect registry: `makeApp({ effects })` takes a plain
  `EffectMap` (`Record<effectType, EffectFn>`); duplicate effect types
  throw at `makeApp` time. `defeffect`/`lookupEffect` and the global
  registry are deleted — clean cutover, no deprecation shim. Every
  component that registered effects exports a named effect map
  instead: `hoverEffects` (`toggle`), `selectEffects` (`select`),
  `workerEffectEffects`, focus's `request-focus` rides the mount wiring
  (it is mount plumbing, not an app effect). Consumers compose:
  `makeApp({ effects: { ...hoverEffects, ...selectEffects } })`.
- Registered effects keep their `(dispatch, ...args)` signature in this
  change; the `dispatch` they receive is now the app's OWN top-level
  dispatch closure (per-app, not the module's). Effect-model semantics
  (composition, atomicity, `ctx.later`) are `make-effects-transactional`.
- Render cache: keyed by component identity
  (`WeakMap<Component, Map<propsKey, value>>`), no global name
  namespace; redefining a component resets ONLY that component's cache
  (replacing its props map). The `render_cached` corpus constraint is
  updated to say identity, not name.
- App-owned context: the focus surface, the label measure and the
  scheme move from module globals into the mount/app context
  (`ViewContext`/`EffectContext` extra-keys seam, which already exists
  for container size and lane); `configureLabelMeasure` is deleted;
  `views/nodes.ts` captures the measure from the context
  (`text_measure_injected` mechanism unchanged — labels still capture
  the measure at construction).
- `app.dispose()`: after dispose, dispatch is a reported no-op (strict
  profile: throws), the installed scheduler (add-render-scheduler seam)
  is dropped, and pending top-level dispatches do nothing. Minimal by
  design: add-resource-scopes layers scope-based teardown on top; this
  change only closes the dispatch loop.
- Remaining module-level mutable bindings are decided one by one:
  `commits.ts:88` collector → dispatch-local; `ref.ts:191` dollarTable
  → per ops-app; `worker_effect/client.ts:251` idCounter → client
  closure; `hover.ts:63` instance counter → per-defineComponent id
  source; `phase-timers` counters and the WeakMap pure-memo caches
  (`views/geometry.ts:156`, `events/group-index.ts:47`,
  component identity cache) are DOCUMENTED carve-outs (instrumentation
  and content-derived memos over immutable data — no cross-app
  semantics), recorded in the lint allowlist with rationale comments.

## Non-goals

- No effect-signature change, no transactional batches, no `ctx.later`,
  no `profile` flag — `make-effects-transactional`.
- No scope/cancellation machinery — add-resource-scopes.
- No render/paint-context changes, no router changes — fix-reuse-paint-
  context, close-view-protocol.
- No public export-map change — consolidate-public-surface (this
  change only deletes `defeffect`/`lookupEffect` from whatever barrel
  lists them).
- No scheduler landing — this change only guarantees dispose drops
  whatever scheduling seam exists at merge time.

## Impact

- Affected specs: `effect-dispatch` (MODIFIED: `registry_global` →
  per-app registry; ADDED: app disposal, effect-map install, duplicate
  rejection), `component-model` (MODIFIED: `render_cached` keyed by
  identity), `distribution-packaging` (MODIFIED via
  add-architecture-guards's module-state requirement: WeakMap
  content-derived memos exempted; rule now hard error).
- Affected code: `src/effects/dispatch.ts` (registry removal, dispose),
  `src/model/component-cache.ts` + `src/model/component.ts`,
  `src/spa/focus.ts`, `src/spa/mount-wire.ts`, `src/views/nodes.ts`
  (measure), `src/effects/commits.ts`, `src/effects/ref.ts`,
  `src/components/{hover,select,worker_effect,numeric}` (effect maps),
  `src/docs/dom.ts`, barrel exports (`defeffect` gone), eslint config
  (ratchet → error), baselines shrink.
- Affected tests: `tests/effect-dispatch.test.ts`,
  `tests/spa-mount*.test.ts`, component tests using `defeffect`
  (`rg 'defeffect\(' tests`), plus new per-app isolation and duplicate
  rejection tests.
- Dependencies: `add-architecture-guards` (lint ratchet), 
  `separate-library-from-apps` (counter fixtures already moved).
- Risk: silent behavior change for consumers who relied on global
  registration ordering — mitigated by the throw-on-duplicate (loud,
  at makeApp) and the migration notes; the docs guides that teach
  `defeffect` are updated in consolidate-public-surface (interim:
  CONTRIBUTING notes the new pattern).
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
