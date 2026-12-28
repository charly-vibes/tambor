// Purpose: distribution.packaging — the DOM-free core subpath barrel
//   (typing-model p-core-dom: the core has zero DOM dependencies).
// Responsibilities: re-export the view model and layout, the state-path
//   system, refs, portability, the typed component model (defui), the
//   typed effect/dispatch layer and the event bubble layer — everything
//   needed to build views, handlers and apps that a non-DOM backend can
//   render, including the runtime-invalidation commit types and
//   App.subscribe delivery contract.
// Rationale: openspec/changes/add-distribution-packaging separates the
//   DOM-free core (./core) from DOM/SPA parts (./spa, ./dom) so embedders
//   and non-browser hosts never pull DOM modules transitively. Every
//   module star-exports: one name per concept on the public surface
//   (consolidate-public-surface) — `Handler` is the view handler union
//   (views), the state handler is `StateHandler` (effects), the event
//   node types live only in views — so the barrel needs no explicit
//   named lists (the TS2308 workarounds are gone).

export * from "./views/model.ts";
export * from "./views/layout.ts";
export * from "./effects/paths.ts";
export * from "./refs.ts";
export * from "./portable.ts";
export * from "./effects/component.ts";
export * from "./effects/effect-types.ts";
export * from "./effects/dispatch.ts";
export * from "./events/bubble.ts";
