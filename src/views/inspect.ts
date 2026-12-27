/**
 * Purpose: a read-only, plain-data projection of a view tree, so tests and
 *   debugging can print and compare views that hold functions.
 * Responsibilities: inspectView — per node its type, key, text, bounds,
 *   the names of the events it has handlers for, and its children;
 *   unrecognized node types report as "unknown". No handler is ever
 *   called and the tree is never changed.
 * Rationale: openspec/specs/view-model/spec.md is the design authority for
 *   the nodes and their geometry; this module only reports what the tree
 *   and the geometry queries already say. It is deliberately absent from
 *   the public barrels — exporting it is a separate API decision.
 */

import { bounds, children, isElem, origin } from "./geometry.ts";
import type { Elem } from "./nodes.ts";

// x and y are the node's origin relative to its parent.
export interface ViewBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ViewReport {
  readonly type: string;
  readonly key?: string | number;
  readonly text?: string;
  // null when the geometry queries cannot measure the subtree.
  readonly bounds: ViewBounds | null;
  readonly events: readonly string[];
  readonly children: readonly (ViewReport | null)[];
}

// The fields read off a node; which ones exist depends on its type.
interface AnyNodeFields {
  readonly type?: unknown;
  readonly key?: string | number;
  readonly text?: string;
  readonly eventType?: string;
  readonly onClick?: unknown;
  readonly drawables?: unknown;
}

// Known node types outside the view model (the event layer and the
// backend primitives): reported by name, but geometry does not cover them.
const UNMEASURED_TYPES: Readonly<Record<string, true>> = {
  "wrap": true,
  "bubble": true,
  "text-selection": true,
  "text-cursor": true,
  "image": true,
  "arc": true,
  "rotate": true,
  "scale": true,
  "scissor": true,
};

function eventsOf(node: AnyNodeFields): readonly string[] {
  switch (node.type) {
    case "handler":
    case "wrap":
      return [node.eventType!];
    case "button":
      /** a button's on-click fires on mouse-down (button_fires_on_down) */
      return node.onClick === undefined ? [] : ["mouse-down"];
    default:
      return [];
  }
}

/**
 * The geometry of a view-model node or group whose children all measured;
 * geometry throws on anything else, so it is never asked. Non-finite
 * values would not survive JSON, and adding 0 turns -0 into 0.
 */
function boundsOf(elem: Elem, kids: ViewReport["children"]): ViewBounds | null {
  if (kids.some((kid) => kid !== null && kid.bounds === null)) return null;
  const [x, y] = origin(elem);
  const [width, height] = bounds(elem);
  if (![x, y, width, height].every(Number.isFinite)) return null;
  return { x: x + 0, y: y + 0, width: width + 0, height: height + 0 };
}

/**
 * The nodes to report under a node: the geometry queries' children for a
 * view-model node, whatever a foreign or draw node carries otherwise.
 */
function childrenOf(elem: unknown, modelled: boolean): readonly unknown[] {
  if (modelled) return children(elem as Elem);
  const { drawables } = elem as AnyNodeFields;
  return Array.isArray(drawables) ? drawables : [];
}

// The key of a keyed wrapper and the text of a label or button.
function factsOf(node: AnyNodeFields): Pick<ViewReport, "key" | "text"> {
  switch (node.type) {
    case "keyed":
      return { key: node.key! };
    case "label":
    case "button":
      return { text: node.text! };
    default:
      return {};
  }
}

// The report of one node (not nil, not a group).
function nodeReport(elem: unknown): ViewReport {
  const node = elem as AnyNodeFields;
  const modelled = isElem(elem);
  const known = modelled || UNMEASURED_TYPES[node.type as string] === true;
  const kids = childrenOf(elem, modelled).map(inspectView);
  return {
    type: known ? (node.type as string) : "unknown",
    ...(modelled ? factsOf(node) : {}),
    bounds: modelled ? boundsOf(elem as Elem, kids) : null,
    events: known ? eventsOf(node) : [],
    children: kids,
  };
}

/**
 * Project a view tree (view-model, event-layer or draw nodes) to plain
 * JSON data. Nil projects to null.
 */
export function inspectView(elem: unknown): ViewReport | null {
  if (elem == null) return null;
  if (Array.isArray(elem)) {
    const kids = elem.map(inspectView);
    return { type: "group", bounds: boundsOf(elem as Elem, kids), events: [], children: kids };
  }
  return nodeReport(elem);
}
