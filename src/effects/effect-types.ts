/**
 * Purpose: typing.model on the core dispatcher — the app's discriminated
 *   effect union, the dispatch that accepts only its members, the typed
 *   on-intercept and the event handler signatures.
 * Responsibilities: derive AppEffect<S, E> from the builtins (whose paths
 *   are rooted at S) and the argument types of the app's effect functions;
 *   check a value against the focus of the path it is written through;
 *   close app.dispatch only when the effect keys are known.
 * Rationale: openspec/specs/typing-model/spec.md is the design authority.
 *   The type system does all the rejecting; at runtime an effect is the
 *   same plain array the dispatcher always took (types_erased).
 */

import type { Ref } from "../refs.ts";
import { on, type HandlerNode, type IntentList, type Elem, type Handler, type Vec2 } from "../views/model.ts";
import type { CollectPath, Path } from "./paths-core.ts";
import type { DispatchFn, Effect, EffectMap } from "./dispatch.ts";

/** What makeApp takes as effects: one map, or maps it composes. */
export type Effects = EffectMap | readonly EffectMap[];

type MapsOf<E> = E extends readonly (infer M)[] ? M : E;
type KeysOf<M> = M extends unknown ? keyof M & string : never;
type ArgsOfFn<F> = F extends (ctx: never, ...args: infer A) => unknown ? A : never;
type CustomArgs<M, K> = M extends unknown ? (K extends keyof M ? ArgsOfFn<M[K]> : never) : never;

/** The builtin effects' argument tuples, paths rooted at the app state. */
interface BuiltinArgs<S> {
  set: [path: Path<S> | CollectPath<S, unknown>, value: unknown];
  update: [path: Path<S> | CollectPath<S, unknown>, fn: ((...args: never[]) => unknown) | Ref, ...args: unknown[]];
  delete: [path: Path<S>];
  get: [path: Path<S>];
  lane: [key: string, fn: ((old: never) => unknown) | Ref];
  "clipboard-copy": [text: string];
  "clipboard-cut": [text: string];
}

type TypeName<E> = keyof BuiltinArgs<unknown> | KeysOf<MapsOf<E>>;

type ArgsFor<S, E, K> = K extends keyof BuiltinArgs<S> ? BuiltinArgs<S>[K] : CustomArgs<MapsOf<E>, K>;

/** An EffectMap-typed (or omitted) effects option names no key, so the
 * vocabulary is open. */
type IsOpen<E> = string extends KeysOf<MapsOf<E>> ? true : false;

/** The effect union of an app with state S and effects E. */
export type AppEffect<S, E extends Effects> = IsOpen<E> extends true
  ? Effect
  : { [K in TypeName<E>]: readonly [K, ...ArgsFor<S, E, K>] }[TypeName<E>];

type FocusOf<P> = P extends { readonly __focus?: infer T } ? T : unknown;

type UpdateFn<P, A extends unknown[]> = P extends CollectPath<infer _S, infer C, infer F>
  ? (collected: C, old: F, ...args: A) => F
  : (old: FocusOf<P>, ...args: A) => FocusOf<P>;

/** A set or update through a typed path must match the path's focus; any
 * other effect, and an update by ref, passes as it is. */
type CheckEffect<X> = X extends readonly ["set", infer P, unknown]
  ? unknown extends FocusOf<P>
    ? X
    : readonly ["set", P, FocusOf<P>]
  : X extends readonly ["update", infer P, infer Fn, ...infer A]
    ? unknown extends FocusOf<P>
      ? X
      : Fn extends Ref
        ? X
        : readonly ["update", P, UpdateFn<P, A>, ...A]
    : X;

type CheckBatch<B> = { [I in keyof B]: CheckEffect<B[I]> };

/** The overloads of the closed dispatch, declared as methods so an App<S>
 * is still an App. The update forms come first so an unannotated update
 * function infers its parameter from the path. */
interface Dispatching<S, E extends Effects> {
  dispatch<C, F, A extends unknown[]>(
    effect: readonly ["update", CollectPath<S, C, F>, (collected: C, old: F, ...args: A) => F, ...A],
  ): undefined;
  dispatch<T, A extends unknown[]>(
    effect: readonly ["update", Path<S, T>, (old: NoInfer<T>, ...args: A) => NoInfer<T>, ...A],
  ): undefined;
  dispatch<const X extends AppEffect<S, E>>(effect: X & CheckEffect<X>): undefined;
  dispatch<const B extends readonly AppEffect<S, E>[]>(batch: [...B] & CheckBatch<B>): undefined;
  dispatch<const X extends AppEffect<S, E>>(...effect: X & CheckEffect<X>): undefined;
  dispatch(input: null | undefined): undefined;
}

/** dispatch closed to the app's effect union. */
export type TypedDispatch<S, E extends Effects> = Dispatching<S, E>["dispatch"];

export type AppDispatch<S, E extends Effects> = IsOpen<E> extends true ? DispatchFn : TypedDispatch<S, E>;

/** on(type, fn) with fn's parameters inferred from the registered effect. */
export type TypedOn<S, E extends Effects> = <K extends TypeName<E>>(
  type: K,
  fn: ((...args: ArgsFor<S, E, K>) => IntentList) | IntentList | Ref,
  ...drawables: readonly Elem[]
) => HandlerNode;

/** The view layer's `on`, typed by an app's effects:
 * `typedOn<State, typeof effects>()`. */
export function typedOn<S, E extends Effects>(): TypedOn<S, E> {
  return (type, fn, ...drawables) => on(type, fn as unknown as Handler, ...drawables);
}

/** A slot that may hold a function, a `fn | Ref` one included. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- Function is the only way to detect function-bearing slots at the type level
type FnSlots<X> = { [I in keyof X]: Extract<X[I], Function> extends never ? never : true };

/** The function-bearing mark: does the effect carry a function argument
 * (serialisable_effects)? Paths are plain data. Slot by slot, so an open
 * rest argument does not hide the function before it. */
export type FunctionBearing<X extends Effect> = true extends FnSlots<X>[number & keyof FnSlots<X>]
  ? true
  : false;

/** A mouse-down handler: the pointer position in, the effect batch out.
 * The delivery also passes the event as an optional second argument. */
export type MouseDownHandler = (
  pos: Vec2,
  event?: { readonly pointerType?: "mouse" | "touch" | "pen" },
) => readonly Effect[];

/** The default handler a wrap-on handler receives first. */
export type DefaultHandler = (state: unknown, effects: readonly Effect[]) => unknown;

/** A wrap-on handler: the default handler first, then the event
 * arguments (wrap_on_middleware). */
export type WrapOnHandler<D extends DefaultHandler = DefaultHandler> = (
  defaultHandler: D,
  pos: Vec2,
) => readonly Effect[];
