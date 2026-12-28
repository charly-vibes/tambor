// Purpose: effect.commits — the commit/publication machinery of a
//   dispatching app (split out of effects/dispatch.ts).
// Responsibilities: define the runtime-invalidation ChangeSet (known
//   keypaths vs the conservative unknown fallback) and the frozen
//   DispatchCommit (previousState, state, ChangeSet, sequence starting
//   at 1, strictly increasing); own per-dispatch change collection —
//   builtin path edits record their paths, custom effects flip the
//   ChangeSet to unknown — into the collector of the dispatch pass that
//   applies them; publish one frozen commit
//   per top-level dispatch and deliver it to subscribers in
//   registration order, isolating a throwing listener — later listeners
//   still receive the commit and the first error is re-thrown after the
//   delivery pass — while a dispatch made during delivery queues as its
//   own later commit.
// Rationale: openspec/specs/effect-dispatch/spec.md and the
//   add-runtime-invalidation change are the design authorities. This
//   module is publication-only: it never applies effects or schedules
//   repaints, so the dispatch loop (dispatch.ts) depends on it one-way.
//   The DispatchFn type is a type-only import — erased at runtime, so
//   no import cycle exists despite dispatch.ts re-exporting these
//   symbols for its existing importers.

import type { Path, Step } from "./paths.ts";
import type { DispatchFn, Effect } from "./dispatch.ts";

// Runtime-invalidation ChangeSet (add-runtime-invalidation): what a
// dispatch touched, as data. Known narrows to the touched keypaths;
// unknown is the conservative fallback (full re-derive downstream).
export interface KnownChange {
  readonly kind: "known";
  /** the touched paths, exactly as dispatched */
  readonly paths: readonly Path[];
}

export interface UnknownChange {
  readonly kind: "unknown";
  /** why the change could not be narrowed to paths */
  readonly reason: string;
}

export type ChangeSet = KnownChange | UnknownChange;

// The immutable commit published after each top-level dispatch: one
// frozen object shared by every subscriber (add-runtime-invalidation).
// The freeze is deep at one level — the ChangeSet and the known paths
// array are frozen with it.
export interface DispatchCommit {
  readonly previousState: unknown;
  readonly state: unknown;
  readonly changes: ChangeSet;
  /**
   * The normalized batch of Effect vectors this dispatch applied,
   * frozen (add-gallery-inspector §1). Additive and optional: commits
   * published by seams outside makeApp's publish path MAY omit it, and
   * its presence changes no dispatch/repaint semantics.
   */
  readonly intents?: readonly Effect[];
  /** strictly increasing, starting at 1 */
  readonly sequence: number;
}

export type CommitListener = (commit: DispatchCommit) => void;

// Per-dispatch path collection: builtin path edits record their paths,
// custom effects flip the whole ChangeSet to unknown (conservative).
export interface ChangeCollector {
  paths: Path[];
  unknownReason: string | null;
  /**
   * The normalized batch the dispatch is applying (add-gallery-inspector
   * §1): buildCommit publishes it as the commit's frozen `intents`
   * array. Absent for seams outside makeApp's publish path.
   */
  intents?: readonly Effect[];
}

// keypath steps unwrap to their bare keys so a one-keypath path reads
// as ["n"]; non-keypath navigators pass through untouched.
function plainPath(path: Path): Path {
  return path.map((step) =>
    Array.isArray(step) && step[0] === "keypath" ? (step[1] as Step) : step,
  );
}

/** Records what one applied effect touched: builtin path edits report the
 * path as dispatched, keypath steps unwrapped; a custom handler effect has
 * no path annotations, so the ChangeSet degrades to unknown (conservative
 * full re-derive). */
export function annotateChange(
  collector: ChangeCollector | null,
  type: unknown,
  args: readonly unknown[],
): void {
  if (collector === null) return;
  if (type === "set" || type === "update" || type === "delete") {
    collector.paths.push(plainPath(args[0] as Path));
  } else {
    collector.unknownReason ??= "custom handler";
  }
}

type DispatchInput = Parameters<DispatchFn>[0];

/** Dispatches that queued ones may queue in turn before it is a runaway. */
const DEFERRED_CAP = 1024;

export interface CommitStream {
  publish: (previousState: unknown, collector: ChangeCollector) => void;
  subscribe: (listener: CommitListener) => () => void;
  isDelivering: () => boolean;
  /** queues a dispatch made during delivery as its own later commit */
  enqueue: (input: DispatchInput, rest: unknown[]) => void;
}

/** A dispatch queued to run as its own later commit. */
export interface PendingDispatch {
  input: DispatchInput;
  rest: unknown[];
}

interface CommitStreamState {
  sequence: number;
  delivering: boolean;
  /** the queue is being run; a commit made from it leaves the rest to that run */
  draining: boolean;
  listeners: CommitListener[];
  pending: PendingDispatch[];
  getState: () => unknown;
  getDispatch: () => DispatchFn;
}

// the ChangeSet freezes too (the commit freeze is shallow): the known
// paths array is COPIED so a listener cannot mutate the collector's
// live array through the published commit
function buildCommit(
  state: CommitStreamState,
  previousState: unknown,
  collector: ChangeCollector,
): DispatchCommit {
  const changes: ChangeSet =
    collector.unknownReason !== null
      ? Object.freeze({ kind: "unknown", reason: collector.unknownReason })
      : Object.freeze({ kind: "known", paths: Object.freeze([...collector.paths]) });
  // the applied batch rides the commit as frozen plain data
  // (add-gallery-inspector §1); absent for seams that never fill it
  const intents =
    collector.intents === undefined
      ? {}
      : { intents: Object.freeze([...collector.intents]) };
  return Object.freeze({
    previousState,
    state: state.getState(),
    changes,
    ...intents,
    sequence: state.sequence,
  });
}

// Throw isolation (add-runtime-invalidation task 2.3): a throwing
// listener does not prevent later listeners from receiving the commit —
// each delivery is wrapped, the FIRST error is collected, and it is
// re-thrown only after every listener was served (delivery order
// otherwise unchanged; no-op when nothing throws).
function deliverCommit(
  state: CommitStreamState,
  commit: DispatchCommit,
): { error: unknown } | null {
  let firstError: { error: unknown } | null = null;
  // snapshot at dispatch start: unsubscribes during delivery affect
  // only the NEXT commit
  for (const listener of [...state.listeners]) {
    try {
      listener(commit);
    } catch (error) {
      firstError ??= { error };
    }
  }
  return firstError;
}

/** The first effect type a queued dispatch names. */
function typeOf({ input }: PendingDispatch): string {
  if (!Array.isArray(input)) return String(input);
  const head: unknown = input[0];
  return String(Array.isArray(head) ? head[0] : head);
}

/** A queued dispatch lands as its own new commit with a strictly greater
 * sequence; one that throws does not strand the ones behind it, and the
 * first error surfaces afterwards. The queue runs in one loop, never
 * nested; what was waiting at the start is not limited, what gets queued
 * while it runs is capped and the excess dropped. */
function drainPending(state: CommitStreamState): void {
  if (state.draining) return;
  state.draining = true;
  let failed: { error: unknown } | null = null;
  let left = state.pending.length + DEFERRED_CAP;
  while (state.pending.length > 0) {
    const next = state.pending.shift()!;
    if (left-- === 0) {
      state.pending.length = 0;
      failed ??= { error: new Error(`deferred dispatch cap (${DEFERRED_CAP}) exceeded: ${typeOf(next)}`) };
      break;
    }
    try {
      state.getDispatch()(next.input, ...next.rest);
    } catch (error) {
      failed ??= { error };
    }
  }
  state.draining = false;
  if (failed !== null) throw failed.error;
}

// publishes the frozen commit after a top-level dispatch's effects
// apply, then delivers it to the snapshot of subscribers in
// registration order
function publishCommit(
  state: CommitStreamState,
  previousState: unknown,
  collector: ChangeCollector,
): void {
  state.sequence += 1;
  const commit = buildCommit(state, previousState, collector);
  state.delivering = true;
  let firstError: unknown;
  let hasFirstError = false;
  try {
    const delivered = deliverCommit(state, commit);
    if (delivered !== null) {
      firstError = delivered.error;
      hasFirstError = true;
    }
  } finally {
    state.delivering = false;
  }
  // the drain runs before the collected error surfaces so a THROWING
  // reentrant effect cannot swallow firstError — the first collected
  // error surfaces even when the queue itself fails mid-drain (throw
  // isolation, task 2.3); the drain's own error surfaces only when no
  // listener error was collected
  let drainError: { error: unknown } | null = null;
  try {
    drainPending(state);
  } catch (error) {
    drainError = { error };
  }
  if (hasFirstError) throw firstError;
  if (drainError !== null) throw drainError.error;
}

// subscription takes effect immediately; an unsubscribe made during
// delivery affects only the NEXT commit (delivery snapshots the list)
function subscribeListener(listeners: CommitListener[], listener: CommitListener): () => void {
  listeners.push(listener);
  return () => {
    const index = listeners.indexOf(listener);
    if (index !== -1) listeners.splice(index, 1);
  };
}

/**
 * The per-app commit stream: sequence, subscriber list, delivery pass
 * and the reentrant-dispatch queue. `getState` reads the app's current
 * state at publish time; `getDispatch` yields the app's outer dispatch,
 * which drains the pending queue after delivery.
 */
export function makeCommitStream(
  getState: () => unknown,
  getDispatch: () => DispatchFn,
): CommitStream {
  // runtime-invalidation: per-app commit sequence starting at 1; a
  // dispatch made during delivery queues as its own later commit
  // (strictly increasing sequences, no deadlock)
  const state: CommitStreamState = {
    sequence: 0,
    delivering: false,
    draining: false,
    listeners: [],
    pending: [],
    getState,
    getDispatch,
  };
  return {
    publish: (previousState, collector) => publishCommit(state, previousState, collector),
    subscribe: (listener) => subscribeListener(state.listeners, listener),
    isDelivering: () => state.delivering,
    enqueue: (input, rest) => {
      state.pending.push({ input, rest });
    },
  };
}
