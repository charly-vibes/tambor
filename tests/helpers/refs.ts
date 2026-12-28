/**
 * Purpose: the refs both portable-handler test files share.
 * Responsibilities: a ref naming its answer, the closure it stands for
 *   and a view that draws nothing.
 * Rationale: openspec/specs/event-model/spec.md "Handlers may be data".
 */

import { defref } from "../../src/refs.ts";
import type { Elem, IntentList } from "../../src/views/model.ts";

/** The closure "t/tag" stands for: its name, then the arguments. */
export function tagWith(name: string) {
  return (...args: readonly unknown[]): IntentList => [[name, ...args]];
}
export const tag = defref("t/tag", tagWith);

export function noView(): Elem {
  return [];
}
