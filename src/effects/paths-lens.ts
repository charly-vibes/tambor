/**
 * Purpose: state.paths / typing.model — the typed path builders: root,
 *   key, nth, filter, take, drop, nilToVal, collectOne and compose.
 * Responsibilities: build Path<S, T> values with the documented
 *   inferred types (key narrows to the property type, nth to the
 *   element type, filter/take/drop keep the array type, nilToVal
 *   removes undefined, collectOne prepends the collected type to the
 *   update function parameters). Every result is a plain navigator
 *   array, so it is effect data as it stands.
 * Rationale: openspec/specs/typing-model/spec.md is the design authority.
 *   The S/T phantoms exist only in the types (types_erased): each builder
 *   appends the exact navigator step state.paths defines.
 */

import type { Ref } from "../refs.ts";
import type { CollectPath, Path, Step } from "./paths-core.ts";

function extend<S, T>(p: readonly Step[], step: Step): Path<S, T> {
  return [...p, step] as readonly Step[] as Path<S, T>;
}

/** The root path: the whole state. */
export function root<S>(): Path<S, S> {
  return [];
}

/** key narrows to the property type. */
export function key<S, C, K extends keyof C & string>(p: Path<S, C>, k: K): Path<S, C[K]> {
  return extend(p, ["keypath", k]);
}

/** nth narrows to the element type. */
export function nth<S, E>(p: Path<S, readonly E[]>, i: number): Path<S, E> {
  return extend(p, ["nth", i]);
}

/** filter keeps the array type. */
export function filter<S, E>(p: Path<S, readonly E[]>, pred: ((e: E) => boolean) | Ref): Path<S, readonly E[]> {
  return extend(p, ["filter", pred]);
}

/** take keeps the array type. */
export function take<S, E>(p: Path<S, readonly E[]>, n: number): Path<S, readonly E[]> {
  return extend(p, ["take", n]);
}

/** drop keeps the array type. */
export function drop<S, E>(p: Path<S, readonly E[]>, n: number): Path<S, readonly E[]> {
  return extend(p, ["drop", n]);
}

/** nilToVal removes undefined: the default replaces a nil location. */
export function nilToVal<S, T>(p: Path<S, T | undefined>, v: T): Path<S, T> {
  return extend(p, ["nil-to-val", v]);
}

/** collectOne collects the value at the target path and prepends it to
 * the update function parameters; the location itself is transparent. */
export function collectOne<S, T>(target: Path<S, T>): CollectPath<S, T, S> {
  return [["collect-one", target]] as readonly Step[] as CollectPath<S, T, S>;
}

/** Composing a collect path with a continuation keeps the collected
 * type and moves the final focus. */
export function compose<S, C, F, B>(p1: CollectPath<S, C, F>, p2: Path<F, B>): CollectPath<S, C, B>;
/** Composing Path<S, A> with Path<A, B> yields Path<S, B>. */
export function compose<S, A, B>(p1: Path<S, A>, p2: Path<A, B>): Path<S, B>;
export function compose(p1: readonly Step[], p2: readonly Step[]): readonly Step[] {
  return [...p1, ...p2];
}
