/**
 * Purpose: typing.model components — defui, the derived dollar props, the
 *   declared-defaults transform and the augmentable render context.
 * Responsibilities: defui infers the props type from the render function,
 *   so a missing required prop or an extra unknown prop fails to compile
 *   (component_generic); the call site adds a `$k` of type Path<Root, P[k]>
 *   for each key k (dollar_keys_derived); a declared default makes the
 *   prop optional at the call site and defined in the body
 *   (defaults_typed); AppContext is extended by declaration merging
 *   (context_augmentable).
 * Rationale: openspec/specs/typing-model/spec.md is the design authority.
 *   The mappings are pure types; the runtime is the render call with the
 *   defaults filled in (types_erased).
 */

import type { Elem } from "../views/model.ts";
import type { Path } from "./paths-core.ts";

export interface AppContext {
  /** the built-in focus member (app.toplevel keeps focus in context) */
  readonly focus: unknown;
}

/** Each key k gains a `$k` of type Path<Root, P[k]>. */
export type DollarProps<P extends object, Root> = {
  [K in keyof P & string as `$${K}`]: Path<Root, P[K]>;
};

/** The call-site props: the required ones, the defaulted ones made
 * optional, and the derived dollar paths. */
export type CallProps<P extends object, D extends object, Root> = {
  [K in keyof P as K extends keyof D ? never : K]: P[K];
} & { [K in keyof D]?: D[K] } & DollarProps<P, Root>;

/** A component produced by defui, generic in the root state its dollar
 * paths point into. A caller passing no context gets one carrying only
 * the built-in focus; augmented fields are the caller's to supply. */
export interface DefuiComponent<P extends object, D extends object> {
  <Root>(props: CallProps<P, D, Root>, context?: AppContext): Elem;
}

/** defui infers the props type from the render function. */
export function defui<P extends object>(
  render: (props: P, context: AppContext) => Elem,
): DefuiComponent<P, Record<never, never>>;
/** With declared defaults: optional at the call site, required in the
 * render signature. */
export function defui<P extends object, D extends Partial<P>>(
  render: (props: P, context: AppContext) => Elem,
  defaults: Readonly<D>,
): DefuiComponent<P, D>;
export function defui<P extends object>(
  render: (props: P, context: AppContext) => Elem,
  defaults?: Readonly<Partial<P>>,
): DefuiComponent<P, Partial<P>> {
  const component = <Root>(props: CallProps<P, Partial<P>, Root>, context?: AppContext): Elem =>
    render({ ...defaults, ...props } as P, context ?? ({ focus: undefined } as AppContext));
  return component as DefuiComponent<P, Partial<P>>;
}
