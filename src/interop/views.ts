// Purpose: interop.model — the view constructors the host languages
//   build views with, plus the single place iterable inputs are
//   normalized.
// Responsibilities: vstack(...) as a constructor over the core node union
//   (plain_data_api); `label` is the core constructor re-exported from
//   the interop barrel (same call shape — one `label` per concept,
//   consolidate-public-surface); vstack accepts either rest
//   arguments or one array or any other iterable of children,
//   normalizing to an array once at the boundary so apply and direct
//   array calls both work (variadic_and_array, iterable_inputs).
// Rationale: openspec/specs/interop-model/spec.md is the design authority. The
//   normalization is exactly one toArray pass at the boundary — the
//   lazy results of squint map and for arrive as iterables and are
//   collected here, never later. Strings are node text, never child
//   lists, so a lone string stays a single child rather than
//   exploding into characters.

import {
  label as coreLabel,
  translate,
  type Elem,
  type TranslateNode,
} from "../views/model.ts";
import { verticalLayout } from "../views/layout.ts";
import { jsOps } from "./ops.ts";

function isList(x: unknown): boolean {
  if (x === null || x === undefined || typeof x === "string") return false;
  return typeof (x as Iterable<unknown>)[Symbol.iterator] === "function";
}

/**
 * vstack accepts rest arguments or one array (or any other iterable) of
 * children and stacks them top to bottom. The stack is wrapped in one
 * node, so a lone nested vstack is a child, not a list to spread.
 */
export function vstack(...args: readonly unknown[]): TranslateNode {
  const children =
    args.length === 1 && isList(args[0]) ? jsOps.toArray(args[0]) : args;
  const views = children.map((child) =>
    typeof child === "string" ? coreLabel(child) : (child as Elem),
  );
  return translate(0, 0, verticalLayout(views));
}
