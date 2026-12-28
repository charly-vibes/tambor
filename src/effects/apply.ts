/**
 * Purpose: effect.dispatch — applying the effects of one app (split out
 *   of effects/dispatch.ts).
 * Responsibilities: the per-app parts an application needs (registry,
 *   lane store, state box, handler, the collector of the dispatch pass
 *   now applying, the disposed flag); install effect maps into the
 *   registry (duplicate types throw); apply one effect (lane, registered
 *   function or state handler) and one whole pass; report ignored and
 *   unknown effects.
 * Rationale: openspec/specs/effect-dispatch/spec.md is the design
 *   authority. The dispatch loop (dispatch.ts) decides when to apply,
 *   commit and repaint; this module only applies. Its imports from
 *   dispatch.ts are types only — erased, so there is no runtime cycle.
 */

import { annotateChange, type ChangeCollector } from "./commits.ts";
import type {
  Cell,
  DispatchFn,
  Effect,
  EffectContext,
  EffectFn,
  EffectMap,
  Handler,
  LaneStore,
} from "./dispatch.ts";

/** Everything applying needs from its owning app. */
export interface ApplyDeps {
  lane: LaneStore;
  registry: Map<string, EffectFn>;
  ctx: EffectContext;
  handler: Handler;
  /** the app's current state, shared with the dispatch loop */
  box: { state: unknown };
  /** the atom-like cell the state mirrors into, if the app was given one */
  cell?: Cell<unknown> | undefined;
  /** the change collector of the dispatch pass now applying */
  collector: ChangeCollector | null;
  disposed: boolean;
}

/** tap> — an unknown or ignored effect is reported, never thrown. */
export function tap(value: unknown): void {
  console.log(value);
}

export function reportDisposed(type: unknown): void {
  tap(`dispatch after dispose ignored: ${String(type)}`);
}

/** Adds the maps to one app's registry, all or nothing: a type already
 * present (or repeated across the maps) throws. Returns the removal. */
export function installEffects(registry: Map<string, EffectFn>, maps: readonly EffectMap[]): () => void {
  const added = new Map<string, EffectFn>();
  for (const map of maps) {
    for (const [type, fn] of Object.entries(map)) {
      if (registry.has(type) || added.has(type)) throw new Error(`duplicate effect type: ${type}`);
      added.set(type, fn);
    }
  }
  for (const [type, fn] of added) registry.set(type, fn);
  return () => {
    for (const type of added.keys()) registry.delete(type);
  };
}

/** interaction-lane: the lane effect mutates the app's ephemeral lane
 * store, never the state — lane[key] = updateFn(lane[key]). */
function applyLane(lane: LaneStore, args: readonly unknown[]): void {
  const [key, fn] = args as [string, (old: unknown) => unknown];
  lane[key] = fn(lane[key]);
}

/**
 * Applies one effect. A disposed app ignores it (an effect's late reply
 * included). The lane effect runs registry-style BEFORE any state
 * handler, so custom handlers (undo history, external stores) cannot drop
 * lane writes; the store also rides the ctx extra-keys seam for handler
 * reads. A registered effect receives dispatch first and effects it
 * dispatches are applied before it returns (no repaint); anything else
 * goes through the state handler, mirroring into the cell.
 */
export function applyEffect(effect: Effect, deps: ApplyDeps, internalDispatch: DispatchFn): void {
  const [type, ...args] = effect;
  if (deps.disposed) return reportDisposed(type);
  if (type === "lane") return void applyLane(deps.lane, args);
  annotateChange(deps.collector, type, args);
  const fn = typeof type === "string" ? deps.registry.get(type) : undefined;
  if (fn) return void fn(internalDispatch, ...args);
  deps.box.state = deps.handler(deps.box.state, [effect], deps.ctx);
  if (deps.cell) deps.cell.value = deps.box.state;
}

/**
 * The effects-apply section of a dispatch, collecting into this pass's
 * collector (saved and restored, so a reentrant dispatch of the same app
 * publishes its own): an app-supplied dispatch receives every effect
 * (degrading the ChangeSet to unknown), otherwise each goes through
 * applyOne.
 */
export function applyPass(
  custom: ((effect: Effect) => unknown) | undefined,
  deps: ApplyDeps,
  applyOne: (effect: Effect) => void,
  collector: ChangeCollector,
  batch: readonly Effect[],
): void {
  const outer = deps.collector;
  deps.collector = collector;
  try {
    for (const effect of batch) {
      if (custom && !deps.disposed) {
        collector.unknownReason ??= "custom dispatch";
        custom(effect);
      } else {
        applyOne(effect);
      }
    }
  } finally {
    deps.collector = outer;
  }
}
