// Purpose: interop.model — the public API barrel: ES module with named
//   exports and no top-level side effects (esm_named_exports), free
//   functions taking data first (free_functions).
// Responsibilities: re-export the interop surface under stable names,
//   including the runtime-invalidation commit types (ChangeSet,
//   DispatchCommit) that ride the dispatch surface. There is no
//   interDispatch: the ops app rides the core dispatcher (app.ts).
// Rationale: openspec/specs/interop-model/spec.md is the design authority. Everything
//   here is a function, a constant or a sentinel — no methods, no
//   builder chains, no reliance on this; and importing this module runs
//   no side effect, so squint and shadow-cljs can require it plainly.

export type { DataOps } from "./ops.ts";
export { jsOps } from "./ops.ts";
export {
  makeRegistry,
  seamDelete,
  seamSelect,
  seamSet,
  seamUpdate,
} from "./seam.ts";
export { makeOpsApp, type OpsApp, type OpsAppOptions } from "./app.ts";
// label is the core view constructor (views/model), re-exported so host
// languages build the same nodes the docs teach (same call shape).
export { label } from "../views/model.ts";
export { vstack } from "./views.ts";
export {
  type ChangeSet,
  type CommitListener,
  type DispatchCommit,
  type KnownChange,
  type UnknownChange,
} from "../effects/dispatch.ts";
export { concatPath, each, filterNav, nthNav } from "./paths.ts";
export { defui } from "./defui.ts";
export { memo, createSelector, type Memoized, type Selected } from "../components/memo/memo.ts";
export {
  TERMINATED_MESSAGE,
  makeWorkerEffect,
  makeWorkerEffectRunner,
  type WorkerEffectClient,
} from "../components/worker_effect/client.ts";
export {
  runWorkerEffect,
  type WorkerEffectHandler,
  type WorkerEffectRequest,
  type WorkerEffectResponse,
} from "../components/worker_effect/envelope.ts";
export {
  workerEffectEffects,
  workerEffectHandler,
  type WorkerEffectErrorEffect,
  type WorkerEffectReplyEffect,
  type WorkerEffectSpawnEffect,
} from "../components/worker_effect/effect.ts";
export {
  canvasLayer,
  layerHost,
  cachedRaster,
  rasterize,
  bufferEquals,
  type CanvasLayerOpts,
  type CanvasLayerFn,
  type NamedLayerOpts,
  type NamedLayerFn,
  type LayerDraw,
  type CanvasLayerNode,
  type LayerRaster,
} from "../components/canvas_layer/index.ts";
export {
  appendSeries,
  boundedSeries,
  foldSeries,
  newestSeries,
  type BoundedSeries,
} from "../components/ring_buffer/ring_buffer.ts";
