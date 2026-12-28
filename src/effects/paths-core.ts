// Purpose: shared atoms of the state.paths path system — symbols,
//   types and path normalization.
// Responsibilities: define the special symbols (ALL/FIRST/LAST/
//   MAP-VALS/END/META), the Navigator/Step/Path types, the navigator
//   vocabulary, and normalize (nested path arrays flatten; keypath-list
//   expands to nested keypath steps; the path navigator splices its
//   path); small value helpers shared by the walk.
// Rationale: openspec/specs/state-paths/spec.md is the design authority. Splitting
//   the atoms out keeps paths.ts a thin public-API surface and the
//   walk machinery self-contained (tambor-272).

import { fnOf, type Ref, type RefHost } from "../refs.ts";

export const ALL = "ALL";
export const FIRST = "FIRST";
export const LAST = "LAST";
export const MAP_VALS = "MAP-VALS";
export const END = "END";
export const META = "META";

export type SpecialSymbol =
  | typeof ALL
  | typeof FIRST
  | typeof LAST
  | typeof MAP_VALS
  | typeof END
  | typeof META;

export type Navigator = readonly [name: string, ...args: unknown[]];
export type Step = Navigator | SpecialSymbol;
/**
 * A lens from the state type S to the focused type T: at runtime the
 * navigator steps and nothing else. The phantom members never exist on a
 * value (types_erased); a bare `Path` leaves both ends open. __state is a
 * method so the root compares bivariantly: an open path fits any app, a
 * path rooted in an unrelated state fits none.
 */
export type Path<S = unknown, T = unknown> = readonly Step[] & {
  __state?(state: S): void;
  readonly __focus?: T;
  /** a plain path is never a collect path */
  readonly __collect?: never;
};

/**
 * A path prefixed by a collect-one step: the value at the collected path C
 * is prepended to the update function parameters; F is the final focus.
 */
export type CollectPath<S, C, F = C> = readonly Step[] & {
  __state?(state: S): void;
  readonly __collected?: C;
  readonly __focus?: F;
  readonly __collect: true;
};
export type Pred = (x: unknown) => boolean;

/** Carve-out (constant lookup table): read-only, filled once at load and
 * identical for every app. */
const SPECIALS: ReadonlySet<string> = new Set([ALL, FIRST, LAST, MAP_VALS, END, META]);

/** Carve-out (constant lookup table), as SPECIALS. */
const NAVIGATORS: ReadonlySet<string> = new Set([
  "keypath",
  "nth",
  "seq-nth",
  "by-key",
  "filter",
  "take",
  "drop",
  "nil-to-val",
  "keypath-list",
  "collect-one",
  "rest-args-map",
  "path",
  "const",
]);

export function isNavigator(step: unknown): step is Navigator {
  return Array.isArray(step) && typeof step[0] === "string" && NAVIGATORS.has(step[0]);
}

export function isSpecial(step: unknown): step is SpecialSymbol {
  return typeof step === "string" && SPECIALS.has(step);
}

// Nested path arrays flatten (nested_paths_flatten); keypath-list
// expands to nested keypath steps; the path navigator splices its path.
export function normalize(path: Path): Path {
  const out: Step[] = [];
  for (const step of path) {
    if (isSpecial(step) || isNavigator(step)) {
      if (Array.isArray(step)) {
        const name = step[0] as string;
        if (name === "keypath-list") {
          for (const k of step[1] as readonly PropertyKey[]) out.push(["keypath", k] as Navigator);
        } else if (name === "path") {
          out.push(...normalize(step[1] as Path));
        } else {
          out.push(step);
        }
      } else {
        out.push(step);
      }
    } else if (Array.isArray(step)) {
      out.push(...normalize(step as Path));
    } else {
      throw new Error(`unknown navigator: ${String(step)}`);
    }
  }
  return out;
}

export const DELETED: unique symbol = Symbol("deleted");

export type Mode = "select" | "write";

// Per-walk context threaded through the recursion.
export interface Ctx {
  readonly root: unknown;
  readonly collects: unknown[];
  readonly mode: Mode;
  /** set on strict writes (effect.dispatch): the path as given, named by a miss */
  readonly strict?: Path | undefined;
  /** the write deletes: an absent key or index is nothing to remove */
  readonly removing?: boolean | undefined;
  /** resolves the filter refs of the path */
  readonly refs?: RefHost | undefined;
}

/** Deep equality of path data: arrays by element and plain objects (refs
 * and what they carry) by key; anything else by identity. */
export function samePath(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => samePath(v, b[i]));
  }
  if (!isPlain(a) || !isPlain(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && samePath(a[k], b[k]))
  );
}

function isPlain(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

/** A positional or key step addressed nothing: loud on strict writes only. */
export function missed(ctx: Ctx): void {
  if (ctx.strict !== undefined) throw new Error(`path miss: ${JSON.stringify(ctx.strict)}`);
}

/** A delete at a key its container does not hold misses. */
export function missedKey(ctx: Ctx, value: unknown, key: PropertyKey): void {
  if (!ctx.removing) return;
  if (isAbsent(value) || (typeof value === "object" && !Object.hasOwn(value as object, key))) missed(ctx);
}

/** A write outside the sequence misses; at the length it appends, so only
 * a delete misses there. */
export function missedIndex(ctx: Ctx, index: number, length: number): void {
  if (ctx.mode !== "write") return;
  if (index < 0 || index > length || (ctx.removing && index === length)) missed(ctx);
}

// The leaf applied when the path is exhausted.
export type Leaf = (old: unknown, collects: readonly unknown[]) => unknown;

// The recursive step-walk, passed to handlers so the handler modules
// stay acyclic (no handler-module → dispatcher import).
export type WalkFn = (
  value: unknown,
  path: readonly unknown[],
  i: number,
  ctx: Ctx,
  leaf: Leaf,
  writeKey?: boolean,
) => unknown;

export function selectLeaf(old: unknown): unknown {
  return old;
}

// Structural-sharing write helpers.
export function cloneWith(value: object, key: PropertyKey, child: unknown): object {
  if (Array.isArray(value)) {
    const out = [...(value as unknown[])];
    out[key as number] = child;
    return out;
  }
  return { ...(value as Record<PropertyKey, unknown>), [key]: child };
}

export function withoutKey(value: object, key: PropertyKey): object {
  if (Array.isArray(value)) {
    return (value as unknown[]).filter((_, i) => i !== (key as number));
  }
  const out = { ...(value as Record<PropertyKey, unknown>) };
  delete out[key];
  return out;
}

export function isAbsent(value: unknown): boolean {
  return value === null || value === undefined;
}

export function entriesOf(value: unknown): [PropertyKey, unknown][] {
  return Object.entries(value as Record<PropertyKey, unknown>) as [PropertyKey, unknown][];
}

export function keywordPred(pred: Pred | string | Ref, refs?: RefHost): Pred {
  if (typeof pred === "string") return (x) => Boolean((x as Record<string, unknown> | null)?.[pred]);
  return typeof pred === "function" ? pred : (fnOf(pred, refs) as Pred);
}
