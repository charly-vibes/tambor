// Purpose: the state.paths walk engine — dispatch and entry points.
// Responsibilities: the single recursive walk dispatches each path step
//   to a per-navigator handler (special symbols in paths-walk-specials,
//   navigator tuples in paths-walk-navigators); select/set/update/
//   delete build a context and run the walk to a leaf.
// Rationale: openspec/specs/state-paths/spec.md is the design authority — never
//   improvise semantics beyond its constraint rows. Dispatch is a table
//   lookup so walk itself stays tiny; handlers receive the walk as
//   their first argument, keeping the module graph acyclic (tambor-272).

import type { RefHost } from "../refs.ts";
import {
  DELETED,
  normalize,
  selectLeaf,
  type CollectPath,
  type Ctx,
  type Leaf,
  type Path,
  type Step,
  type WalkFn,
} from "./paths-core.ts";
import { SPECIAL_HANDLERS } from "./paths-walk-specials.ts";
import { NAV_HANDLERS } from "./paths-walk-navigators.ts";

// The single recursive walk. In select mode it returns the value at the
// end of the path; in write mode it returns the (possibly new)
// container at the current level, or DELETED when a delete removed it.
export const walk: WalkFn = (value, path, i, ctx, leaf, writeKey = true) => {
  if (i >= path.length) return leaf(value, ctx.collects);

  const step = path[i] as Step;

  if (typeof step === "string") {
    const handler = SPECIAL_HANDLERS[step];
    if (handler === undefined) throw new Error(`unknown navigator: ${String(step)}`);
    return handler(walk, value, step, path, i, ctx, leaf, writeKey);
  }

  const name = step[0] as string;
  const handler = NAV_HANDLERS[name];
  if (handler === undefined) throw new Error(`unknown navigator: ${String(name)}`);
  return handler(walk, value, step, path, i, ctx, leaf, writeKey);
};

// Shared walk for the elementwise sequence navigators (ALL): every
// element is a selected location.
export function walkSeq(
  value: unknown[],
  path: readonly unknown[],
  i: number,
  ctx: Ctx,
  leaf: Leaf,
  start: number,
  end: number,
): unknown {
  const children: unknown[] = [];
  for (let j = start; j < end; j++) {
    children.push(walk(value[j], path, i + 1, ctx, leaf, true));
  }
  if (ctx.mode === "select") return children;
  const kept = children.filter((c) => c !== DELETED);
  const unchanged =
    kept.length === value.length && kept.every((c, j) => c === value[j]);
  return unchanged ? value : kept;
}

/** select returns the path's focus: unknown for an untyped path. A path
 * with a filter ref needs the app's `refs`. */
export function select<S, T>(state: S, path: Path<S, T>, refs?: RefHost): NoInfer<T> {
  const ctx: Ctx = { root: state, collects: [], mode: "select", refs };
  return walk(state, normalize(path), 0, ctx, selectLeaf) as T;
}

/** The Ctx flags a write may carry: those of the strict builtins and the refs. */
export type WriteFlags = Pick<Ctx, "strict" | "removing" | "refs">;

/** One write walk. */
export function writePath(state: unknown, path: Path, leaf: Leaf, flags?: WriteFlags): unknown {
  const ctx: Ctx = { ...flags, root: state, collects: [], mode: "write" };
  return walk(state, normalize(path), 0, ctx, leaf);
}

/** The update leaf: collected values, then the old value, then the args. */
export function updateLeaf(
  f: (old: unknown, ...args: unknown[]) => unknown,
  args: readonly unknown[],
): Leaf {
  return (old, collects) => {
    const all: unknown[] = [...collects, old, ...args];
    return f(all[0] as unknown, ...all.slice(1));
  };
}

/** set requires the path's focus type. */
export function setPath<S, T>(state: S, path: Path<S, T>, v: NoInfer<T>, refs?: RefHost): S {
  return writePath(state, path, () => v, { refs }) as S;
}

/** update over a collect path: the collected value is prepended to the
 * function parameters. */
export function updatePath<S, C, F, A extends unknown[]>(
  state: S,
  path: CollectPath<S, C, F>,
  f: (collected: C, old: F, ...args: A) => F,
  ...args: A
): S;
/** update over a plain path: the function receives the old focus. */
export function updatePath<S, T, A extends unknown[]>(
  state: S,
  path: Path<S, T>,
  f: (old: T, ...args: A) => T,
  ...args: A
): S;
export function updatePath(
  state: unknown,
  path: readonly Step[],
  f: (...args: never[]) => unknown,
  ...args: unknown[]
): unknown {
  return writePath(state, path, updateLeaf(f as (old: unknown, ...a: unknown[]) => unknown, args));
}

export function deletePath(state: unknown, path: Path, refs?: RefHost): unknown {
  return writePath(state, path, () => DELETED, { refs });
}
