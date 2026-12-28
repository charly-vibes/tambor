/**
 * Purpose: effect.dispatch — applying one batch of one app as a
 *   transaction (split out of effects/dispatch.ts).
 * Responsibilities: the per-app parts an application needs (registry,
 *   lane store, state box, handler, the queue of the running
 *   transaction, the disposed flag); install effect maps into the
 *   registry (duplicate types throw); expand registered effects into the
 *   follow-ups they return (breadth-first, capped); apply the expanded
 *   batch against a working state and lane, swapping on success and
 *   restoring on failure; report ignored effects.
 * Rationale: openspec/specs/effect-dispatch/spec.md is the design
 *   authority. The dispatch loop (dispatch.ts) decides when to apply,
 *   commit and repaint; this module only applies. Its imports from
 *   dispatch.ts are types only — erased, so there is no runtime cycle.
 */

import { isBuiltin } from "../portable.ts";
import { fnOf, type RefHost } from "../refs.ts";
import { tap } from "./builtins.ts";
import { MissingRow } from "./paths-walk-keyed.ts";
import { annotateChange, type ChangeCollector, type PendingDispatch } from "./commits.ts";
import type {
  Cell,
  Effect,
  EffectContext,
  EffectFn,
  EffectMap,
  LaneStore,
  StateHandler,
  Profile,
} from "./dispatch.ts";

/** Follow-up expansions one dispatch may run before it is a runaway cycle. */
const EXPANSION_CAP = 1024;

/** Everything applying needs from its owning app. */
export interface ApplyDeps {
  lane: LaneStore;
  registry: Map<string, EffectFn>;
  ctx: EffectContext;
  handler: StateHandler;
  profile: Profile;
  /** strict profile over the default handler: an unregistered, non-builtin type is unknown */
  closed: boolean;
  /** the app's current state, shared with the dispatch loop */
  box: { state: unknown };
  /** the atom-like cell the state mirrors into, if the app was given one */
  cell?: Cell<unknown> | undefined;
  /** dispatches made while a transaction runs; null when none runs */
  deferred: PendingDispatch[] | null;
  disposed: boolean;
  /** told of a batch refused because a row it addresses is gone */
  onMissingRow: (missing: MissingRow) => void;
}

export function reportDisposed(type: unknown): void {
  tap(`dispatch after dispose ignored: ${String(type)}`);
}

/** Adds the maps to one app's registry, all or nothing: a type already
 * present (or repeated across the maps) throws, and so does a builtin
 * name. Returns the removal, which works once. */
export function installEffects(registry: Map<string, EffectFn>, maps: readonly EffectMap[]): () => void {
  const added = new Map<string, EffectFn>();
  for (const map of maps) {
    for (const [type, fn] of Object.entries(map)) {
      if (isBuiltin(type)) throw new Error(`builtin effect type cannot be registered: ${type}`);
      if (registry.has(type) || added.has(type)) throw new Error(`duplicate effect type: ${type}`);
      added.set(type, fn);
    }
  }
  for (const [type, fn] of added) registry.set(type, fn);
  let installed = true;
  return () => {
    if (!installed) return;
    installed = false;
    for (const type of added.keys()) registry.delete(type);
  };
}

function assertKnown(type: unknown, deps: ApplyDeps): void {
  if (deps.closed && !isBuiltin(type)) throw new Error(`unknown effect type: ${String(type)}`);
}

/** The types from the previous occurrence of the capped effect down to it. */
function cycleOf(queue: readonly Effect[], parents: readonly number[], at: number): string {
  const type = queue[at]![0];
  const names = [String(type)];
  for (let i = parents[at]; i !== undefined; i = parents[i]) {
    names.unshift(String(queue[i]![0]));
    if (queue[i]![0] === type) break;
  }
  return names.join(" -> ");
}

/** Appends what one registered effect returned, remembering who returned it. */
function queueFollowUps(queue: Effect[], parents: number[], from: number, follow: unknown): void {
  if (!Array.isArray(follow)) return;
  for (const next of follow as readonly Effect[]) parents[queue.push(next) - 1] = from;
}

/**
 * Runs every registered effect of the batch and of the follow-ups they
 * return, breadth-first, and yields the builtin and handler effects in
 * the order they apply. No state has moved yet, so a throw here (unknown
 * type, runaway cycle) leaves everything untouched. Null when an effect
 * disposed the app.
 */
function expandBatch(
  batch: readonly Effect[],
  deps: ApplyDeps,
  collector: ChangeCollector,
): readonly Effect[] | null {
  if (!batch.some((effect) => deps.registry.has(effect[0] as string))) {
    for (const effect of batch) assertKnown(effect[0], deps);
    return batch;
  }
  const queue = [...batch];
  const parents: number[] = [];
  const out: Effect[] = [];
  let expansions = 0;
  for (let i = 0; i < queue.length && !deps.disposed; i++) {
    const [type, ...args] = queue[i]!;
    const fn = deps.registry.get(type as string);
    if (fn === undefined) {
      assertKnown(type, deps);
      out.push(queue[i]!);
      continue;
    }
    if (i >= batch.length && ++expansions > EXPANSION_CAP) {
      throw new Error(`effect expansion cap (${EXPANSION_CAP}) exceeded: ${cycleOf(queue, parents, i)}`);
    }
    annotateChange(collector, type, args);
    queueFollowUps(queue, parents, i, fn(deps.ctx, ...args));
  }
  return deps.disposed ? null : out;
}

/** Lane writes to take back on rollback: key, whether it existed, old value. */
type LaneUndo = [key: string, had: boolean, old: unknown][];

/** interaction-lane: the lane effect mutates the app's ephemeral lane
 * store, never the state — lane[key] = updateFn(lane[key]). */
function applyLane(lane: LaneStore, effect: Effect, undo: LaneUndo, refs: RefHost | undefined): void {
  const [, key, fn] = effect as [string, string, unknown];
  undo.push([key, Object.hasOwn(lane, key), lane[key]]);
  lane[key] = fnOf(fn, refs)(lane[key]);
}

function restoreLane(lane: LaneStore, undo: LaneUndo): void {
  for (let i = undo.length - 1; i >= 0; i--) {
    const [key, had, old] = undo[i]!;
    if (had) lane[key] = old;
    else delete lane[key];
  }
}

/**
 * Applies the expanded effects against a working state and swaps it in
 * once, on success. The lane effect runs before any state handler, so
 * custom handlers cannot drop lane writes; they write the live store
 * (ctx.lane stays current) and are undone if the batch fails.
 */
function applyBatch(effects: readonly Effect[], deps: ApplyDeps, collector: ChangeCollector): void {
  let working = deps.box.state;
  let touched = false;
  let done = false;
  const undo: LaneUndo = [];
  try {
    for (const effect of effects) {
      if (deps.disposed) break;
      if (effect[0] === "lane") {
        applyLane(deps.lane, effect, undo, deps.ctx.refs);
        continue;
      }
      annotateChange(collector, effect[0], effect.slice(1, 2));
      working = deps.handler(working, [effect], deps.ctx);
      touched = true;
    }
    done = !deps.disposed;
  } finally {
    if (!done) restoreLane(deps.lane, undo);
  }
  if (!done || !touched) return;
  deps.box.state = working;
  if (deps.cell) deps.cell.value = working;
}

/** An app-supplied dispatch receives every effect as given; the store it
 * owns is its own to roll back. */
function applyCustom(
  custom: (effect: Effect) => unknown,
  batch: readonly Effect[],
  deps: ApplyDeps,
  collector: ChangeCollector,
): void {
  collector.unknownReason ??= "custom dispatch";
  for (const effect of batch) {
    if (deps.disposed) reportDisposed(effect[0]);
    else custom(effect);
  }
}

/**
 * Runs one top-level batch as a transaction. Returns the dispatches made
 * while it ran, to run after its commit, or null when nothing is to be
 * committed: the app was disposed mid-batch, or a row the batch
 * addresses is gone (reported, not thrown; a custom dispatch owns its
 * store, so there it throws). A refused or throwing batch leaves state
 * and lane as they were and drops those dispatches.
 */
export function runTransaction(
  custom: ((effect: Effect) => unknown) | undefined,
  deps: ApplyDeps,
  batch: readonly Effect[],
  collector: ChangeCollector,
): readonly PendingDispatch[] | null {
  const deferred: PendingDispatch[] = [];
  deps.deferred = deferred;
  try {
    if (custom) {
      applyCustom(custom, batch, deps, collector);
    } else {
      const effects = expandBatch(batch, deps, collector);
      if (effects !== null) applyBatch(effects, deps, collector);
    }
  } catch (error) {
    if (custom || !(error instanceof MissingRow)) throw error;
    deps.deferred = null;
    deps.onMissingRow(error);
    return null;
  } finally {
    deps.deferred = null;
  }
  return deps.disposed ? null : deferred;
}
