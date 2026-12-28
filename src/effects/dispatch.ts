// Purpose: effect.dispatch — the dispatch loop: effects as typed data,
//   the per-app effect registry, dispatch with its three overload
//   forms, make-app and app disposal. Commit/publication machinery (ChangeSet,
//   DispatchCommit, subscribe) lives in effects/commits.ts and is
//   re-exported here unchanged for existing importers.
// Responsibilities: define the Effect data shape ([type, ...args]);
//   make-app closes over its own registry built from the app's effect
//   maps (duplicate types throw; applying lives in effects/apply.ts);
//   apply builtins update/set/get/delete and
//   clipboard-copy/clipboard-cut; skip and report unknown types; skip
//   empty or nil batches; apply batches strictly in order; schedule
//   exactly one repaint per dispatch on the next animation frame;
//   accept a plain initial state or an atom-like cell; place the
//   backend's container size and the label measure in the render
//   context; after dispose, report and ignore every dispatch and derive
//   no scheduled repaint; support a custom
//   dispatch for tests, undo history or an external store; own a per-app
//   ephemeral interaction lane the ["lane", key, fn] builtin applies to
//   without touching state identity (lane-only batches publish a commit
//   that still schedules no repaint); drive per-dispatch change
//   collection and publication through commits.ts — builtin path-edit
//   effects report known paths, custom handler effects default to an
//   unknown ChangeSet with a reason; re-export the commit types and
//   subscribe threading from commits.ts.
// Rationale: openspec/specs/effect-dispatch/spec.md and
//   openspec/specs/interaction-lane/spec.md are the design authorities.
//   The dispatcher registers no effects of its own: apps install the
//   maps components export. A registered effect receives dispatch first;
//   effects it dispatches apply before it returns, with one repaint per
//   top-level dispatch. Publication is downstream of dispatch (commits.ts
//   imports DispatchFn type-only, so no runtime cycle).

import { deletePath, select, setPath, updatePath, type Path } from "./paths.ts";
import type { Elem, MeasureFn } from "../views/model.ts";
import { currentLabelMeasure, withLabelMeasure } from "../label.ts";
import {
  makeCommitStream,
  type ChangeCollector,
  type CommitListener,
  type CommitStream,
} from "./commits.ts";
import { applyEffect, applyPass, installEffects, reportDisposed, tap, type ApplyDeps } from "./apply.ts";

export type {
  ChangeSet,
  DispatchCommit,
  KnownChange,
  UnknownChange,
} from "./commits.ts";
export type { CommitListener };

// An effect is a plain array whose first element is its type.
export type Effect = readonly unknown[];

export type EffectFn = (dispatch: DispatchFn, ...args: unknown[]) => unknown;
/** Effect type to handler: the shape components export and apps install. */
export type EffectMap = Readonly<Record<string, EffectFn>>;
export type DispatchFn = (input: DispatchInput, ...rest: unknown[]) => undefined;
export type DispatchInput = string | Effect | readonly Effect[] | null | undefined;
export type Handler = (state: unknown, effects: readonly Effect[], ctx: EffectContext) => unknown;

export interface Backend {
  copyToClipboard?: ((text: string) => void) | undefined;
  containerSize?: readonly [number, number] | null | undefined;
}

export interface EffectContext {
  readonly backend?: Backend | undefined;
  [key: string]: unknown;
}

// The per-app ephemeral interaction lane (interaction-lane): plain
// mutable record, never part of state, reached through the ctx
// extra-keys seam.
export type LaneStore = Record<string, unknown>;

function builtin(state: unknown, effect: Effect, ctx: EffectContext): unknown {
  const [type, ...args] = effect;
  switch (type) {
    case "set":
      return setPath(state, args[0] as Path, args[1]);
    case "update":
      return updatePath(state, args[0] as Path, args[1] as (old: unknown, ...a: unknown[]) => unknown, ...args.slice(2));
    case "delete":
      return deletePath(state, args[0] as Path);
    case "get":
      // get is a pure read: the value at path, state unchanged
      select(state, args[0] as Path);
      return state;
    case "clipboard-copy":
    case "clipboard-cut":
      // writes the string to the system clipboard through the backend
      ctx.backend?.copyToClipboard?.(args[0] as string);
      return state;

    default:
      // an unknown type is reported and skipped; the rest of the
      // batch still runs
      tap(`unknown effect type: ${String(type)}`);
      return state;
  }
}

// The default handler applies builtin effects against the state in
// order; anything unregistered is reported and skipped.
export function defaultHandler(state: unknown, effects: readonly Effect[], ctx: EffectContext): unknown {
  let out = state;
  for (const effect of effects) out = builtin(out, effect, ctx);
  return out;
}

// dispatch accepts a bare type (a single effect), type with args (one
// effect), a sequence of effect vectors (a batch), or an empty/nil batch.
function normalizeBatch(input: DispatchInput, rest: readonly unknown[]): readonly Effect[] {
  if (input === null || input === undefined) return [];
  if (typeof input === "string") return [[input, ...rest]];
  if (Array.isArray(input)) {
    if (input.length > 0 && typeof input[0] === "string") return [input as Effect];
    return input as readonly Effect[];
  }
  return [input as Effect];
}

export interface ViewContext {
  /** the label measure of this derivation (text_measure_injected) */
  measure?: MeasureFn;
  /** the focused path a mount reports (focus_ctx); declared so a view
   * typing its context as `{ focus?: unknown }` stays a ViewFn */
  focus?: unknown;
  [key: string]: unknown;
}
export type ViewFn = (state: unknown, context: ViewContext) => Elem;

export interface Cell<T> {
  value: T;
}

export function cell<T>(initial: T): Cell<T> {
  return { value: initial };
}

export function isCell(x: unknown): x is Cell<unknown> {
  return x !== null && typeof x === "object" && "value" in (x as Record<string, unknown>);
}

/** The stretch container-size key in the render context. */
export const CONTAINER_SIZE_KEY = "stretch/container-size";

export interface AppOptions {
  view: ViewFn;
  /** a plain initial state */
  state?: unknown;
  /** an atom-like cell, used as given (shared, not copied) */
  cell?: Cell<unknown>;
  /** the state handler; defaults to the builtin-applying defaultHandler */
  handler?: Handler | undefined;
  /** this app's effects; a list composes maps and rejects a shared type */
  effects?: EffectMap | readonly EffectMap[] | undefined;
  /** a custom dispatch for tests, undo history or an external store */
  dispatch?: ((effect: Effect) => unknown) | undefined;
  backend?: Backend | undefined;
}

export interface App {
  /** renders with the context: container size and label measure, plus the
   * host's own entries */
  view(context?: ViewContext): Elem;
  dispatch: DispatchFn;
  getState(): unknown;
  /** the app's ephemeral interaction lane (interaction-lane) */
  getLane(): LaneStore;
  /**
   * Subscribe to commits; returns an unsubscribe taking effect from
   * the next commit. Optional on the shared interface (makeApp-backed
   * handles always carry it): apps built on other seams — the ops-app
   * wire — publish no commits, so they may omit the member and
   * accept listeners only through makeApp-backed handles
   * (add-runtime-invalidation).
   */
  subscribe?(listener: CommitListener): () => void;
  /**
   * Add host-owned effects (a mount's request-focus) to this app's
   * registry; throws on a type already present. Returns the removal.
   * Optional for the same reason as subscribe.
   */
  install?(effects: EffectMap): () => void;
  /**
   * Close the dispatch loop: later dispatches (an effect's late replies
   * included) are reported and ignored, and scheduled repaints never
   * derive. Idempotent. The minimal teardown: add-resource-scopes layers
   * its mount root scope on top, and make-effects-transactional turns a
   * post-dispose dispatch into a throw under the strict profile.
   * Optional for the same reason as subscribe.
   */
  dispose?(): void;
}

// make-app accepts an initial state or an atom and an optional handler,
// wraps the handler to skip empty or nil batches, and returns a view
// function.
// exactly one repaint, scheduled on the next animation frame
function scheduleRepaint(repaint: () => void): void {
  if (typeof globalThis.requestAnimationFrame === "function") {
    globalThis.requestAnimationFrame(repaint);
  }
}

// The view entry: builds the render context — the label measure (the
// host's, else the one in scope) and, when the backend gives one, the
// container size under the stretch container-size key — and renders with
// that measure as the one labels capture.
function appView(options: AppOptions, state: unknown, extra: ViewContext | undefined): Elem {
  const measure = extra?.measure ?? currentLabelMeasure();
  const context: ViewContext = { ...extra, measure };
  const size = options.backend?.containerSize;
  if (size !== undefined && size !== null) context[CONTAINER_SIZE_KEY] = size;
  return withLabelMeasure(measure, () => options.view(state, context));
}

// Internal dispatch: effects composed from inside a registered effect
// still apply immediately, but never schedule their own repaint.
function makeInternalDispatch(applyOne: (effect: Effect) => void): DispatchFn {
  return (input, ...rest) => {
    for (const effect of normalizeBatch(input, rest)) applyOne(effect);
  };
}

function makeAppObject(
  options: AppOptions,
  deps: ApplyDeps,
  dispatch: DispatchFn,
  subscribe: (listener: CommitListener) => () => void,
): App {
  return {
    view: (context) => appView(options, deps.box.state, context),
    dispatch,
    getState: () => deps.box.state,
    getLane: () => deps.lane,
    subscribe,
    install: (effects) => installEffects(deps.registry, [effects]),
    dispose: () => {
      deps.disposed = true;
    },
  };
}

// One app's private parts: its registry, its lane store (interaction-lane:
// one plain record, threaded through the effect context's extra-keys
// seam) and its state box.
function makeDeps(options: AppOptions): ApplyDeps {
  const lane: LaneStore = {};
  const deps: ApplyDeps = {
    lane,
    registry: new Map(),
    ctx: { backend: options.backend, lane },
    handler: options.handler ?? defaultHandler,
    box: { state: options.cell !== undefined ? options.cell.value : options.state },
    cell: options.cell,
    collector: null,
    disposed: false,
  };
  installEffects(deps.registry, [options.effects ?? []].flat() as EffectMap[]);
  return deps;
}

// the app's outer dispatch: inert once disposed; a dispatch during
// delivery queues as a new commit, processed after the current delivery
// pass completes
function makeOuterDispatch(deps: ApplyDeps, stream: CommitStream, apply: DispatchFn): DispatchFn {
  return (input, ...rest) => {
    if (deps.disposed) {
      for (const [type] of normalizeBatch(input, rest)) reportDisposed(type);
      return undefined;
    }
    if (stream.isDelivering()) {
      stream.enqueue(input, rest);
      return undefined;
    }
    return apply(input, ...rest);
  };
}

export function makeApp(options: AppOptions): App {
  const deps = makeDeps(options);
  const applyOne = (effect: Effect): void => applyEffect(effect, deps, internalDispatch);
  const internalDispatch = makeInternalDispatch(applyOne);
  // the per-app commit stream: publish/subscribe/delivery and the
  // reentrant-dispatch queue live in commits.ts
  const stream = makeCommitStream(() => deps.box.state, () => dispatch);
  // the repaint derives through app.view, which a mount binds to its own
  // measure, so it warms the cache the mount draws from
  const repaint = (): void => void app.view();
  const apply = makeAppDispatch(options, deps, applyOne, stream.publish, repaint);
  const dispatch = makeOuterDispatch(deps, stream, apply);
  const app = makeAppObject(options, deps, dispatch, stream.subscribe);
  return app;
}

// The app dispatch: normalize, apply (custom dispatch first, applyOne
// otherwise), then exactly one repaint — skipped for a lane-only batch
// (interaction-lane lane_batch_no_repaint): it changed nothing the view
// derives from, so a 60 Hz lane stream costs no per-event
// re-derivation; any state effect repaints once as usual
// (single_repaint).
function makeAppDispatch(
  options: AppOptions,
  deps: ApplyDeps,
  applyOne: (effect: Effect) => void,
  publish: (previousState: unknown, collector: ChangeCollector) => void,
  repaint: () => void,
): DispatchFn {
  return (input, ...rest) => {
    const batch = normalizeBatch(input, rest);
    // an empty batch calls no handler and triggers no repaint
    if (batch.length === 0) return;

    // change collection spans the whole top-level dispatch: builtin
    // path edits record their paths, any custom effect degrades the
    // ChangeSet to unknown (conservative full re-derive)
    const collector: ChangeCollector = { paths: [], unknownReason: null, intents: batch };
    const previousState = deps.box.state;
    applyPass(options.dispatch, deps, applyOne, collector, batch);
    // an effect disposed the app mid-batch: nothing publishes or repaints
    if (deps.disposed) return;

    // a lane-only batch changed nothing the view derives from
    // (interaction-lane lane_batch_no_repaint): it still publishes its
    // commit (commits_published — every top-level dispatch publishes
    // exactly one), but the lane builtin leaves no path annotations, so
    // the ChangeSet carries the lane marker (unknown, lane-only batch
    // reason) and NO repaint is scheduled. Any state effect in the
    // batch commits and repaints exactly once as usual (single_repaint).
    if (batch.every((effect) => effect[0] === "lane")) {
      collector.unknownReason ??= "lane-only batch";
      publish(previousState, collector);
      return;
    }

    // the frozen commit publishes before the repaint is scheduled
    publish(previousState, collector);

    // exactly one repaint, scheduled on the next animation frame
    scheduleRepaint(() => {
      if (!deps.disposed) repaint();
    });
    return;
  };
}
