// Purpose: interop.model — the seam tier: state operations routed through
//   the DataOps object, and the registry mint for the ops app. There is no
//   dispatch loop here: makeOpsApp (app.ts) rides the core makeApp
//   dispatcher — one commit stream, one per-app registry, transactional
//   batches; this module only translates the state side of the boundary
//   (single-dispatcher).
// Responsibilities: select, set, update and delete over a path with an
//   optional ops object (data_ops_seam); host paths materialized once at
//   the boundary via ops.toArray, so persistent-vector keyword paths are
//   first-class and the state never converts (EVALUATION.md "Seam path
//   materialization"); makeRegistry minting a fresh per-app registry of
//   core effect functions (ops_bound_to_app: data in, data out); the ops
//   state handler applying the builtin effect vectors (set, update, get,
//   delete) through the ops — unknown types reported and skipped, the batch
//   keeps running; strict in-order application comes from the core
//   transaction; no state conversion in either direction
//   (no_boundary_conversion).
// Rationale: openspec/specs/interop-model/spec.md is the design authority. The
//   routing mirrors experiments/tambor-ops.mjs: host data straight in,
//   host data straight out, tags and paths normalized only through the
//   caller's ops. Paths are plain arrays of steps once materialized; their
//   elements are host data (keywords included) and are passed to
//   ops.get/ops.assoc untouched.

import { jsOps, type DataOps } from "./ops.ts";
import { fnOf, isRef, type RefHost } from "../refs.ts";
import type { EffectFn, HandlerContext, StateHandler } from "../effects/dispatch.ts";

/** A fresh registry — per call site, never module-global
 * (ops_bound_to_app). The entries are core effect functions: data in,
 * data out (the follow-up effects), exactly what makeApp installs. */
export function makeRegistry(): Map<string, EffectFn> {
  return new Map<string, EffectFn>();
}

export interface SeamOptions {
  /** the ops to route every state access through; default jsOps */
  ops?: DataOps | undefined;
}

/** The path as plain steps: host path forms (a cherry persistent vector)
 * materialize once, at the boundary, through the caller's ops. */
function steps(ops: DataOps, path: Iterable<unknown>): readonly unknown[] {
  return ops.toArray(path);
}

/** Select the value at a path through the ops. The path is host data —
 * any iterable of steps, a persistent vector included. */
export function seamSelect(state: unknown, path: Iterable<unknown>, options: SeamOptions = {}): unknown {
  const ops = options.ops ?? jsOps;
  let at = state;
  for (const key of steps(ops, path)) {
    at = ops.get(at, key);
    if (at === null || at === undefined) return undefined;
  }
  return at;
}

/** Set a value at a path through the ops, immutably. */
export function seamSet(state: unknown, path: Iterable<unknown>, value: unknown, options: SeamOptions = {}): unknown {
  const ops = options.ops ?? jsOps;
  const at = steps(ops, path);
  const go = (node: unknown, i: number): unknown => {
    if (i >= at.length) return value;
    return ops.assoc(node, at[i], go(ops.get(node, at[i]), i + 1));
  };
  return go(state, 0);
}

/** Update a value at a path through the ops: set with f(old, ...args).
 * The extra arguments travel as one array, leaving the trailing slot for
 * the options (free_functions: data first). */
export function seamUpdate(
  state: unknown,
  path: Iterable<unknown>,
  f: (old: unknown, ...args: unknown[]) => unknown,
  args: readonly unknown[] = [],
  options: SeamOptions = {},
): unknown {
  return seamSet(state, path, f(seamSelect(state, path, options), ...args), options);
}

/** Delete a value at a path through the ops (needs dissoc). */
export function seamDelete(state: unknown, path: Iterable<unknown>, options: SeamOptions = {}): unknown {
  const ops = options.ops ?? jsOps;
  if (ops.dissoc === undefined) return state;
  const at = steps(ops, path);
  if (at.length === 0) return state;
  const parentPath = at.slice(0, -1);
  const key = at[at.length - 1];
  const parent = seamSelect(state, parentPath, options);
  if (parent === null || parent === undefined) return state;
  return seamSet(state, parentPath, ops.dissoc(parent, key), options);
}

/** The update builtin: set with f(old) when the carried f is callable or a
 * ref (refs resolve through the app's ref host). */
function updateAt(state: unknown, path: readonly unknown[], carried: unknown, ops: DataOps, refs: RefHost): unknown {
  const f = isRef(carried) ? fnOf(carried, refs) : carried;
  if (typeof f !== "function") return state;
  return seamSet(state, path, (f as (old: unknown) => unknown)(seamSelect(state, path, { ops })), { ops });
}

/** One builtin effect vector applied through the ops. An unknown type is
 * reported and skipped — the ops vocabulary is the builtins only;
 * registered effects ride the core registry before this runs. */
function opsEffect(state: unknown, effect: readonly unknown[], ops: DataOps, refs: RefHost): unknown {
  switch (effect[0]) {
    case "set":
      return seamSet(state, effect[1] as readonly unknown[], effect[2], { ops });
    case "update":
      return updateAt(state, effect[1] as readonly unknown[], effect[2], ops, refs);
    case "get":
      // a pure read: the value at the path, state unchanged
      seamSelect(state, effect[1] as readonly unknown[], { ops });
      return state;
    case "delete":
      return seamDelete(state, effect[1] as readonly unknown[], { ops });
    default:
      // an unknown type is reported and skipped, never thrown
      console.log(`unknown effect type: ${String(effect[0])}`);
      return state;
  }
}

/** The ops state handler: the state side of the ops boundary. makeOpsApp
 * installs it as the core app's handler, so every builtin effect the
 * dispatcher applies walks its path through the caller's ops; the refs
 * carried by update effects resolve through the app's ref host
 * (HandlerContext). */
export function opsHandler(options: SeamOptions = {}): StateHandler {
  const ops = options.ops ?? jsOps;
  return (state: unknown, effects: readonly (readonly unknown[])[], ctx: HandlerContext): unknown =>
    effects.reduce<unknown>((out, effect) => opsEffect(out, effect, ops, ctx.refs as RefHost), state);
}
