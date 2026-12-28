// Purpose: distribution.packaging — the DOM-free core subpath barrel
//   (typing-model p-core-dom: the core has zero DOM dependencies).
// Responsibilities: re-export model, paths, effect dispatch, events and
//   layout — everything needed to build views, handlers and apps that a
//   non-DOM backend can render, including the runtime-invalidation
//   commit types and App.subscribe delivery contract.
// Rationale: openspec/changes/add-distribution-packaging separates the
//   DOM-free core (./core) from DOM/SPA parts (./spa, ./dom) so embedders
//   and non-browser hosts never pull DOM modules transitively.

// events/bubble's surface is Handler-free; views/model and effects/dispatch
// both export a `Handler` type, so those two modules are re-exported with
// explicit named lists (TS2308 avoidance) instead of star exports.
export * from "./views/model.ts";
export * from "./views/layout.ts";
export * from "./effects/paths.ts";
export {
  defref,
  fnOf,
  ref,
  refHost,
  type Ref,
  type RefCheck,
  type RefDef,
  type RefEnv,
  type RefHost,
  type RefMake,
  type RefMap,
  type Refs,
} from "./refs.ts";
export { closures, fromJson, toJson, type AllowList, type ViewHost } from "./portable.ts";
export { defui, type AppContext, type CallProps, type DefuiComponent, type DollarProps } from "./effects/component.ts";
export {
  typedOn,
  type AppDispatch,
  type AppEffect,
  type DefaultHandler,
  type Effects,
  type FunctionBearing,
  type MouseDownHandler,
  type TypedDispatch,
  type TypedOn,
  type WrapOnHandler,
} from "./effects/effect-types.ts";
export {
  defaultHandler,
  makeApp,
  cell,
  isCell,
  CONTAINER_SIZE_KEY,
  type Cell,
  type DispatchFn,
  type DispatchInput,
  type Effect,
  type EffectContext,
  type EffectFn,
  type EffectMap,
  type HandlerContext,
  type Profile,
  type App,
  type AppOptions,
  type Backend,
  type ChangeSet,
  type CommitListener,
  type DispatchCommit,
  type Handler,
  type KnownChange,
  type UnknownChange,
  type ViewContext,
  type ViewFn,
} from "./effects/dispatch.ts";
export {
  onBubble,
  onPairs,
  wrapOn,
  type BubbleFn,
  type BubbleNode,
  type Intent,
  type IntentList,
  type WrapHandler,
  type WrapNode,
} from "./events/bubble.ts";
