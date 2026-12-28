# Design: move-app-state-into-app

## Ground truth (verified against the worktree)

- Global mutable inventory (grep `^let |^const \w+ = new (Map|Set|WeakMap)`
  over library src): dispatch registry (`effects/dispatch.ts:75`),
  commit collector (`effects/commits.ts:88`), interop `$ref` table
  (`effects/ref.ts:191`), group index WeakMap
  (`events/group-index.ts:47`), phase-timer counters + recording span
  (`events/phase-timers.ts:82-92`), render cache
  (`model/component-cache.ts:72`), focus surface + registration flag
  (`spa/focus.ts:36,43`), mount scheme (`spa/mount-wire.ts:38`),
  geometry bounds WeakMap (`views/geometry.ts:156`), label measure
  override (`views/nodes.ts:161`), hover instance counter
  (`components/hover/hover.ts:63`), worker id counter
  (`components/worker_effect/client.ts:251`).
- `defeffect` callers (rg over src+tests): hover, numeric/counter,
  select/dropdown, worker_effect/effect, docs/dom, effects/dispatch
  (demo effects — moved by separate-library-from-apps), examples/todo,
  spa/focus, and three test files.
- Cache key: `cacheKey` = `component.name + NUL + canonical(props)`
  (`model/component-cache.ts:60-67`); `clearRenderCache()` is called
  from `defineComponent` (`model/component.ts:154`) for ALL components.
  Probe `/tmp/tambor-eval-core/run2.ts` reproduces the collision.
- `ViewContext` already flows to view functions and `EffectContext`
  carries `backend` plus an extra-keys seam (lane, container size)
  (`effects/dispatch.ts:55-69`) — the context plumbing for measure and
  focus exists without new types.
- The interop seam runs per-app registries today
  (`interop/seam.ts:27` `makeRegistry`) — the per-app shape is proven
  in-repo.
- Labels capture their measure at construction
  (`text_measure_injected`, `views/nodes.ts:158-166` comments);
  `configureLabelMeasure` mutates the module global that construction
  reads.

## Decisions

- **D1 Explicit effect maps over a namespaced global.** `makeApp({
  effects })`, duplicates throw. Rejected: namespaced keys
  (`tambor/select`) in one global registry (still cross-app, still
  order-dependent, still silent on typos at install time); rejected:
  auto-collecting component imports (implicit global coupling — the
  NOT-copy spirit). `effects` also accepts a list of maps: an object
  spread overwrites silently, so only a list can detect a collision.
- **D2 WeakMap identity cache stays module-level.** The cache maps
  component OBJECT → props-key → render. Component objects are unique
  per `defineComponent` call, so keying by identity removes the
  collision without any app plumbing, and sharing pure render results
  across apps of the same component is semantically safe (renders are
  pure functions of props). Rejected: per-app caches (plumbing through
  every render path for no semantic gain). Redefinition clears only
  that component's map.
- **D3 Carve-outs are explicit and documented.** Pure-memo WeakMaps
  (bounds, group index, render cache) and the phase-timer
  instrumentation stay module-level with a rationale comment each; the
  lint allowlist records them. Everything else (registry, collector,
  dollarTable, focus, scheme, measure, id/instance counters) becomes
  app-, client-, or component-scoped. A carve-out without a comment
  fails review; the shrink rule still forces cleanup of dead entries.
- **D4 dispose is minimal and strict-profile aware.** Reported no-op
  under the membrane profile (once profiles exist), throw under strict
  (landed by make-effects-transactional; until then the no-op is
  logged). Scheduler teardown composes: whatever scheduling seam exists
  at merge time (rAF guard today, installScheduler after
  add-render-scheduler) is dropped on dispose.
- **D5 request-focus is mount wiring, not an app effect.** The focus
  surface lives in the mount; the effect that focuses it is installed
  by the mount into the app's effect map. Rejected: keeping a global
  focus registry "temporarily" (that is the bug being removed).

## Risks / Trade-offs

- Deleting `defeffect` breaks consumer code at compile time — that is
  the point (fail loud); migration is mechanical
  (`defeffect(t, fn)` → key `fn` in the app's `effects`).
- Component tests that registered effects globally must install maps;
  touched test files are enumerated in tasks.
- The identity cache changes `render_cached`'s letter ("keyed by
  component name") — the corpus delta keeps the property's spirit
  (equal props → cached render; redefinition clears) and updates the
  key description. Membrane fidelity: membrane keys by the namespaced
  Var of the component (identity), so identity keying is the FAITHFUL
  choice, not a divergence.

## Migration

- `defeffect(type, fn)` → include `type: fn` in the app's `effects`
  map; `lookupEffect(type)` → read the map. Duplicate types now throw
  at `makeApp` — merge maps explicitly and rename genuinely colliding
  types. Two apps per page need no other change.
