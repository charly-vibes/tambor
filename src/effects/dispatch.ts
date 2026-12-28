/**
 * Purpose: effect.dispatch — the dispatch loop: effects as typed data,
 *   the per-app effect registry, dispatch with its three overload
 *   forms, make-app and app disposal. Commit/publication machinery (ChangeSet,
 *   DispatchCommit, subscribe) lives in effects/commits.ts, builtins in
 *   effects/builtins.ts, both re-exported here for existing importers.
 * Responsibilities: define the Effect data shape ([type, ...args]),
 *   the profile and the effect context; make-app closes over its own
 *   registry built from the app's effect maps (duplicate types throw);
 *   run each top-level dispatch as one transaction (effects/apply.ts)
 *   with one commit and one repaint on the next animation frame; skip
 *   empty or nil batches; queue dispatches made meanwhile (ctx.later,
 *   reentrant calls) to run after the commit; accept a plain initial
 *   state or an atom-like cell; place the backend's container size and
 *   the label measure in the render context; after dispose, throw
 *   (strict) or report and ignore (membrane) every dispatch and derive
 *   no scheduled repaint; support a custom dispatch for tests, undo
 *   history or an external store; own a per-app ephemeral interaction
 *   lane the ["lane", key, fn] builtin applies to without touching
 *   state identity (lane-only batches publish a commit that still
 *   schedules no repaint); own a per-app ref registry (duplicate names
 *   throw) that the builtins and the router resolve refs in; with
 *   portable, refuse a derived view JSON would change.
 * Rationale: openspec/specs/effect-dispatch/spec.md and
 *   openspec/specs/interaction-lane/spec.md are the design authorities.
 *   The dispatcher registers no effects of its own: apps install the
 *   maps components export. A registered effect receives the effect
 *   context and returns follow-up effects, so a whole batch is known
 *   before any state moves. Publication is downstream of dispatch
 *   (commits.ts imports DispatchFn type-only, so no runtime cycle).
 */

import type { Elem, MeasureFn } from "../views/model.ts";
import { currentLabelMeasure, withLabelMeasure } from "../label.ts";
import { assertPortable } from "../portable.ts";
import { refHost, type RefHost, type Refs } from "../refs.ts";
import { defaultHandler, tap } from "./builtins.ts";
import {
  makeCommitStream,
  type ChangeCollector,
  type CommitListener,
  type CommitStream,
} from "./commits.ts";
import { installEffects, reportDisposed, runTransaction, type ApplyDeps } from "./apply.ts";
import type { AppDispatch, Effects } from "./effect-types.ts";
import type { MissingRow } from "./paths-walk-keyed.ts";

export type {
  ChangeSet,
  DispatchCommit,
  KnownChange,
  UnknownChange,
} from "./commits.ts";
export type { CommitListener };
export { defaultHandler };

// An effect is a plain array whose first element is its type.
export type Effect = readonly unknown[];

/** A registered effect: context and the effect's arguments in, follow-up
 * effects (applied in the same transaction) out. Declared as a method so
 * an effect may type its own arguments and still fit an EffectMap; the
 * app's effect union derives from those argument types. */
export type EffectFn = {
  run(ctx: EffectContext, ...args: unknown[]): readonly Effect[] | void;
}["run"];
/** Effect type to handler: the shape components export and apps install. */
export type EffectMap = Readonly<Record<string, EffectFn>>;
/** The open dispatch. Declared as a method so an app with a closed effect
 * union is still an `App`. */
export type DispatchFn = {
  dispatch(input: DispatchInput, ...rest: unknown[]): undefined;
}["dispatch"];
export type DispatchInput = string | Effect | readonly Effect[] | null | undefined;
/** The state handler: the app's state and effects in, the next state out.
 * Named `StateHandler` because `Handler` is the view handler union — the
 * function, constant-list or ref a node carries (views/nodes) — and the
 * public surface keeps one name per concept (consolidate-public-surface). */
export type StateHandler<S = unknown> = (
  state: S,
  effects: readonly Effect[],
  ctx: HandlerContext,
) => S;

/** "strict" (the default) throws on an unknown effect type, a builtin path
 * miss and a dispatch after dispose; "membrane" keeps the original quirks:
 * report and skip, silent path semantics, reported no-op. */
export type Profile = "strict" | "membrane";

export interface Backend {
  copyToClipboard?: ((text: string) => void) | undefined;
  containerSize?: readonly [number, number] | null | undefined;
}

export interface HandlerContext {
  readonly backend?: Backend | undefined;
  /** absent means strict */
  readonly profile?: Profile | undefined;
  /** the app's ref registry; absent, every ref is unknown */
  readonly refs?: RefHost | undefined;
  [key: string]: unknown;
}

export interface EffectContext extends HandlerContext {
  /**
   * Apply effects as their own top-level dispatch (own commit, own
   * repaint): after the running one commits, or now when none runs.
   * Dropped if the running one rolls back.
   */
  later(effects: readonly Effect[]): void;
}

// The per-app ephemeral interaction lane (interaction-lane): plain
// mutable record, never part of state, reached through the ctx
// extra-keys seam.
export type LaneStore = Record<string, unknown>;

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
export type ViewFn<S = unknown> = (state: S, context: ViewContext) => Elem;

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

export interface AppOptions<S = unknown, E extends Effects = Effects> {
  view: ViewFn<S>;
  /** a plain initial state */
  state?: S;
  /** an atom-like cell, used as given (shared, not copied) */
  cell?: Cell<S>;
  /** the state handler; defaults to the builtin-applying defaultHandler */
  handler?: StateHandler<S> | undefined;
  /** this app's effects; a list composes maps and rejects a shared type.
   * A map with literal keys closes app.dispatch to the builtins and those
   * keys; omitted, or typed EffectMap, the dispatch stays open. */
  effects?: E | undefined;
  /** what this app's ref names mean; a list composes maps and rejects a
   * shared name */
  refs?: Refs | undefined;
  /** the clock refs are lent; Date.now by default */
  now?: (() => number) | undefined;
  /** every derived view is checked and one JSON would change throws,
   * naming where; off by default */
  portable?: boolean | undefined;
  /** how unknown types, path misses and late dispatches fail; "strict" by default */
  profile?: Profile | undefined;
  /** a custom dispatch for tests, undo history or an external store */
  dispatch?: ((effect: Effect) => unknown) | undefined;
  backend?: Backend | undefined;
  /** told when a batch is refused because a by-key row it addresses is
   * gone (a view older than the state); reported through tap by default */
  onMissingRow?: ((missing: MissingRow) => void) | undefined;
}

export interface App<S = unknown, E extends Effects = EffectMap> {
  /** renders with the context: container size and label measure, plus the
   * host's own entries */
  view(context?: ViewContext): Elem;
  dispatch: AppDispatch<S, E>;
  getState(): S;
  /** how unknown types, path misses and late dispatches fail */
  readonly profile: Profile;
  /** the app's ref registry, for whoever routes its views. Optional on the
   * shared interface for the same reason as subscribe. */
  readonly refs?: RefHost | undefined;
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
   * included) throw under the strict profile and are reported and
   * ignored under membrane, and scheduled repaints never derive.
   * Idempotent. The minimal teardown: add-resource-scopes layers its
   * mount root scope on top.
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
  const view = withLabelMeasure(measure, () => options.view(state, context));
  if (options.portable === true) assertPortable(view);
  return view;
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
    profile: deps.profile,
    refs: deps.ctx.refs,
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
function makeDeps(options: AppOptions, later: EffectContext["later"]): ApplyDeps {
  const lane: LaneStore = {};
  const profile = options.profile ?? "strict";
  const handler = options.handler ?? defaultHandler;
  const refs = refHost(options.refs, options.now);
  const deps: ApplyDeps = {
    lane,
    registry: new Map(),
    ctx: { backend: options.backend, lane, profile, later, refs },
    handler,
    profile,
    // a custom handler owns its vocabulary; only the builtins' is closed
    closed: profile === "strict" && handler === defaultHandler,
    box: { state: options.cell !== undefined ? options.cell.value : options.state },
    cell: options.cell,
    deferred: null,
    disposed: false,
    onMissingRow: options.onMissingRow ?? ((missing) => tap(missing.message)),
  };
  installEffects(deps.registry, [options.effects ?? []].flat() as EffectMap[]);
  return deps;
}

/** A dispatch that cannot run now queues: behind the running transaction
 * (dropped if it rolls back), or during delivery as a new commit. */
function queued(deps: ApplyDeps, stream: CommitStream, input: DispatchInput, rest: unknown[]): boolean {
  if (deps.deferred !== null) deps.deferred.push({ input, rest });
  else if (stream.isDelivering()) stream.enqueue(input, rest);
  else return false;
  return true;
}

// after dispose every dispatch is loud (strict) or reported (membrane)
function refuseDisposed(profile: Profile, batch: readonly Effect[]): void {
  if (batch.length === 0) return;
  if (profile === "strict") {
    throw new Error(`dispatch after dispose: ${batch.map(([type]) => String(type)).join(", ")}`);
  }
  for (const [type] of batch) reportDisposed(type);
}

// the app's outer dispatch: closed once disposed, queued while busy
function makeOuterDispatch(deps: ApplyDeps, stream: CommitStream, apply: DispatchFn): DispatchFn {
  return (input, ...rest) => {
    if (deps.disposed) {
      refuseDisposed(deps.profile, normalizeBatch(input, rest));
      return undefined;
    }
    if (queued(deps, stream, input, rest)) return undefined;
    return apply(input, ...rest);
  };
}

export function makeApp<S = unknown, E extends Effects = EffectMap>(
  typed: AppOptions<S, E>,
): App<S, E> {
  /** S and E exist for callers only: the app runs on the open types */
  const options = typed as unknown as AppOptions;
  // later goes through app.dispatch: a mount wraps it to redraw
  const deps = makeDeps(options, (effects) => {
    if (!queued(deps, stream, effects, [])) app.dispatch(effects);
  });
  /** the per-app commit stream: publish/subscribe/delivery and the
   * queued-dispatch drain live in commits.ts */
  const stream: CommitStream = makeCommitStream(() => deps.box.state, () => dispatch);
  // the repaint derives through app.view, which a mount binds to its own
  // measure, so it warms the cache the mount draws from
  const repaint = (): void => void app.view();
  const apply = makeAppDispatch(options, deps, stream, repaint);
  const dispatch = makeOuterDispatch(deps, stream, apply);
  const app: App = makeAppObject(options, deps, dispatch, stream.subscribe);
  return app as unknown as App<S, E>;
}

// The app dispatch: normalize, run the transaction, then one commit and
// exactly one repaint — skipped for a lane-only batch (interaction-lane
// lane_batch_no_repaint): it changed nothing the view derives from, so a
// 60 Hz lane stream costs no per-event re-derivation (single_repaint).
function makeAppDispatch(
  options: AppOptions,
  deps: ApplyDeps,
  stream: CommitStream,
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
    const deferred = runTransaction(options.dispatch, deps, batch, collector);
    // disposed mid-batch or a missing row: nothing publishes or repaints
    if (deferred === null) return;

    /** a lane-only batch still publishes its commit (commits_published),
     * but the lane builtin leaves no path annotations, so the ChangeSet
     * carries the lane marker and NO repaint is scheduled */
    const laneOnly = batch.every((effect) => effect[0] === "lane");
    if (laneOnly) collector.unknownReason ??= "lane-only batch";

    /** deferred dispatches queue ahead of any a listener makes; the
     * stream drains them after delivering this commit */
    for (const next of deferred) stream.enqueue(next.input, next.rest);
    stream.publish(previousState, collector);

    // exactly one repaint, scheduled on the next animation frame
    if (!laneOnly) {
      scheduleRepaint(() => {
        if (!deps.disposed) repaint();
      });
    }
    return;
  };
}
