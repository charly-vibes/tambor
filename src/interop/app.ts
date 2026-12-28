// Purpose: interop.model — the app-level seam binding: ops are supplied
//   once when an app is created and passed down internally, never held
//   in module-global state (ops_bound_to_app).
// Responsibilities: makeOpsApp(options) builds a core App — per-app
//   registry, transactional dispatch, one commit stream — and binds the
//   caller's ops to it: the ops state handler applies builtin effects
//   through the caller's ops, the caller's registry rides the core app's
//   registry, and dispatch normalizes the batch and its tags once at the
//   boundary via ops.toArray/ops.tag. Unknown types are reported and
//   skipped (the ops-app quirks ride the membrane profile); two apps with
//   different ops coexist and each behaves per its own ops; each app owns
//   its dollar-name table and publishes commits like any core app.
// Rationale: openspec/specs/interop-model/spec.md is the design authority. Unlike
//   the global effect registry of effect.dispatch, the interop tier
//   keeps its seam per instance: the ops object is constructor state,
//   not module state. There is no second dispatch loop here — the core
//   dispatcher owns batching, transactions, commits and repaint
//   (single-dispatcher).

import { makeApp, type App, type CommitListener, type EffectFn, type EffectMap } from "../effects/dispatch.ts";
import { makeDollarTable, type DollarTable } from "../effects/ref.ts";
import type { Refs } from "../refs.ts";
import { jsOps, type DataOps } from "./ops.ts";
import { opsHandler } from "./seam.ts";

export interface OpsAppOptions {
  /** a plain initial state, passed through unchanged (no conversion) */
  state?: unknown;
  /** the ops supplied once at creation; default jsOps */
  ops?: DataOps | undefined;
  /** the registry consulted before the builtins: core effect functions,
   * data in, data out — installed into the core app's registry, where a
   * builtin name or a duplicate throws (installEffects) */
  registry?: Map<string, EffectFn> | undefined;
  /** what this app's ref names mean */
  refs?: Refs | undefined;
}

export interface OpsApp {
  /** dispatch a batch (or nil) of effect vectors through the app's ops;
   * answers the new state */
  dispatch(batch: unknown): unknown;
  /** the current state — host data straight through */
  getState(): unknown;
  /** subscribe to the app's commits: one commit per dispatch, published
   * by the core dispatcher (data-out) */
  subscribe(listener: CommitListener): () => void;
  /** this app's dollar-name bindings (path.derivation) */
  readonly dollars: DollarTable;
}

/** The builtin effects whose first argument is a path take their host path
 * form materialized once at the dispatch boundary (iterable_inputs), so a
 * cherry persistent-vector path rides the whole pipeline — the commit
 * annotator, the transaction, the seam. */
function isPathEffect(type: unknown): boolean {
  switch (type) {
    case "set":
    case "update":
    case "get":
    case "delete":
      return true;
    default:
      return false;
  }
}

/** The dispatch boundary: the batch, its effect vectors, their tags and
 * the builtin paths normalize once, through the caller's ops
 * (iterable_inputs, tag_namespace_kept); registered effects' arguments
 * stay opaque. */
function boundaryBatch(ops: DataOps, batch: unknown): readonly unknown[] {
  return ops.toArray(batch).map((raw) => {
    const effect = ops.toArray(raw);
    if (effect.length === 0) return effect;
    const tag = ops.tag(effect[0]);
    return isPathEffect(tag)
      ? [tag, ops.toArray(effect[1]), ...effect.slice(2)]
      : [tag, ...effect.slice(1)];
  });
}

export function makeOpsApp(options: OpsAppOptions): OpsApp {
  const ops = options.ops ?? jsOps;
  // the seam is closed over here — never module-global; the core app owns
  // the registry, the transaction and the one commit stream
  const app: App = makeApp({
    // headless: ops apps publish commits, they derive no view (the
    // repaint schedules only when a host provides requestAnimationFrame)
    view: () => null,
    ...(options.state !== undefined ? { state: options.state } : {}),
    handler: opsHandler({ ops }),
    ...(options.registry !== undefined ? { effects: Object.fromEntries(options.registry) as EffectMap } : {}),
    ...(options.refs !== undefined ? { refs: options.refs } : {}),
    // the ops tier keeps its recorded quirks: report and skip an unknown
    // type, and a late dispatch is reported, not thrown
    profile: "membrane",
  });
  return {
    // dispatch answers the new state; the batch crosses the boundary once
    dispatch(batch: unknown): unknown {
      app.dispatch(boundaryBatch(ops, batch));
      return app.getState();
    },
    getState: () => app.getState(),
    // makeApp-backed handles always carry subscribe; the shared App type
    // keeps it optional for other seams
    subscribe: app.subscribe as (listener: CommitListener) => () => void,
    dollars: makeDollarTable(),
  };
}
