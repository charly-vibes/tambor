// Purpose: distribution.packaging — the publishable public API barrel: ES
//   module with named exports and no top-level side effects
//   (esm_named_exports, free_functions — openspec/specs/interop-model).
// Responsibilities: re-export the consumer-facing surface under stable
//   names — the flat interop data API (ops, seam, ops-app, explicit paths,
//   defui) plus the membrane-side modules as namespaces (views, layout,
//   effects, paths, refs, events, timers) and `dispatch`, the event
//   router, so no name collides with the interop barrel.
// Rationale: src/interop/index.ts already aggregates the squint/ClojureScript
//   surface; namespaced modules keep both worlds importable from one
//   entry without renaming. `dispatch` names the event router
//   (events/dispatch) everywhere and the effect machinery is the
//   `effects` namespace (consolidate-public-surface D4). DOM/SPA parts
//   stay behind the ./spa and ./dom subpaths, the component set behind
//   ./components.

export * from "./interop/index.ts";
export * as views from "./views/model.ts";
export * as layout from "./views/layout.ts";
export * as effects from "./effects/dispatch.ts";
export * as paths from "./effects/paths.ts";
export * as refs from "./refs.ts";
export * as events from "./events/bubble.ts";
export * as timers from "./events/phase-timers.ts";
export { dispatch } from "./events/dispatch.ts";
