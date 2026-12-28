/**
 * Purpose: portable handlers — a function written as data: a name plus
 *   the values it closes over.
 * Responsibilities: ref and defref build refs and the maps that give
 *   their names a meaning; refHost makes one app's registry from those
 *   maps (a duplicate name throws); fnOf turns a closure, a constant
 *   list or a ref into a callable, lending a ref its env (an unknown
 *   name throws).
 * Rationale: openspec/specs/event-model/spec.md "Handlers may be data".
 *   Names belong to the app: nothing here registers globally. Bottom
 *   layer, so views, events, effects and paths can all resolve refs.
 */

import { currentLabelMeasure, type LabelMeasure } from "./label.ts";

/** A function as data; `with` holds what the closure would have held. */
export interface Ref {
  readonly ref: string;
  readonly with?: unknown;
}

/** What the host lends a ref at call time; never part of the data. */
export interface RefEnv {
  /** the wrapped body's own intents for the current event */
  readonly inner: () => readonly (readonly unknown[])[];
  /** the label measure in scope, for hit-testing text */
  readonly measure: LabelMeasure;
  /** the app's clock, in milliseconds */
  readonly now: () => number;
}

/** What a name means: the captured data and the env in, the function out. */
export type RefMake = {
  (data: never, env: RefEnv): (...args: never[]) => unknown;
  /** validates the data of a received ref (fromJson) */
  readonly check?: RefCheck | undefined;
};
/** Is this data one the ref can be given? */
export type RefCheck = (data: unknown) => boolean;
/** Name to meaning: the shape components export and apps install. */
export type RefMap = Readonly<Record<string, RefMake>>;
/** What makeApp takes as refs: one map, or maps it composes. */
export type Refs = RefMap | readonly RefMap[];

/** One app's registry. */
export interface RefHost {
  readonly makers: ReadonlyMap<string, RefMake>;
  readonly now: () => number;
}

/** A defined name: called with the data it builds the ref; `refs` is the
 * map that registers it. */
export interface RefDef<D> {
  (...data: undefined extends D ? [data?: D] : [data: D]): Ref;
  readonly refs: RefMap;
}

export function ref(name: string, data?: unknown): Ref {
  return data === undefined ? { ref: name } : { ref: name, with: data };
}

export function defref<D, A extends unknown[], R>(
  name: string,
  make: (data: D, env: RefEnv) => (...args: A) => R,
  check?: RefCheck,
): RefDef<D> {
  const construct = (data?: D): Ref => ref(name, data);
  /** a checked entry wraps make, so the caller's function is not written to */
  const entry = check === undefined ? make : Object.assign((data: D, env: RefEnv) => make(data, env), { check });
  return Object.assign(construct, { refs: { [name]: entry as unknown as RefMake } }) as RefDef<D>;
}

export function refHost(maps: Refs = [], now: () => number = Date.now): RefHost {
  const makers = new Map<string, RefMake>();
  for (const map of [maps].flat() as RefMap[]) {
    for (const [name, make] of Object.entries(map)) {
      if (makers.has(name)) throw new Error(`duplicate ref: ${name}`);
      makers.set(name, make);
    }
  }
  return { makers, now };
}

export function isRef(value: unknown): value is Ref {
  return value !== null && typeof value === "object" && typeof (value as Partial<Ref>).ref === "string";
}

export type AnyFn = (...args: readonly unknown[]) => unknown;

const noInner: RefEnv["inner"] = () => [];

/** A closure as it is; a list as the function that always answers with
 * it; a ref as the function its name means in this host. */
export function fnOf(value: unknown, host?: RefHost, inner: RefEnv["inner"] = noInner): AnyFn {
  if (typeof value === "function") return value as AnyFn;
  if (Array.isArray(value)) return () => value;
  if (!isRef(value)) throw new TypeError("expected a function, a list of effects or a ref");
  const make = host?.makers.get(value.ref);
  if (host === undefined || make === undefined) throw new Error(`unknown ref: ${value.ref}`);
  const env: RefEnv = { inner, measure: currentLabelMeasure(), now: host.now };
  return make(value.with as never, env) as unknown as AnyFn;
}
