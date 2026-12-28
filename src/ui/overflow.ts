// Purpose: the overflow scan of the corpus — at 320 px width no content
//   is wider than the viewport unless inside a horizontal scrollview.
// Responsibilities: overflowNodes walks a tree accumulating absolute
//   positions and reports every node whose right edge extends past the
//   viewport width, skipping subtrees the caller marks as horizontal
//   scroll regions; locate finds a node's absolute origin.
// Rationale: openspec/specs/ui-mobile/spec.md no_horizontal_overflow is the design
//   authority. The walk mirrors the event model's coordinate rule
//   (coords_translated: descending through Translate subtracts x and y
//   — here accumulated additively) and the view model's bounds
//   semantics (origin plus size per child, container_bounds_max). The
//   horizontal-scrollview exemption is stated by the invariant itself;
//   callers pass the identity of the region wrappers their view built.
//   No behavior beyond the corpus.

import { bounds, children, type Node, type Vec2 } from "../views/model.ts";

// One offending node: the node and the absolute right edge that
// extends past the viewport.
export interface OverflowNode {
  readonly node: Node;
  readonly right: number;
}

/**
 * Descendants of a node: a drawables list (union or foreign host node),
 * else the model's children. Exported for the test corpus's scans
 * (tambor-272), which must reuse this walk rather than re-implement it.
 */
export function descendantsOf(node: Node): readonly unknown[] {
  const d = (node as { drawables?: readonly unknown[] }).drawables;
  if (Array.isArray(d)) return d;
  if (node.type === "translate") return [(node as { drawable: unknown }).drawable];
  return children(node);
}

/** Event wrappers draw nothing of their own: only their children can
 * offend. */
const EVENT_WRAPPERS: Readonly<Record<string, true>> = {
  handler: true,
  handlers: true,
  bubble: true,
  wrap: true,
};

// The child offset a node contributes to its descendants.
function offsetOf(node: Node): Vec2 {
  if ((node as { type: string }).type !== "translate") return [0, 0];
  const t = node as { x: number; y: number };
  return [t.x, t.y];
}

/**
 * Every node whose absolute right edge extends past width, excluding
 * subtrees under an exempted node (the horizontal scroll regions). An
 * ancestor of an exempted region is not judged by its own extent, which
 * would include the scrolled content; its other descendants still are.
 */
export function overflowNodes(
  root: unknown,
  width: number,
  exempt?: (node: unknown) => boolean,
): readonly OverflowNode[] {
  const out: OverflowNode[] = [];
  /** Records offenders under `elem`; true when it holds an exempted region. */
  const walk = (elem: unknown, ox: number, oy: number): boolean => {
    if (elem == null) return false;
    if (Array.isArray(elem)) return walkAll(elem, ox, oy);
    if (exempt !== undefined && exempt(elem)) return true;
    const node = elem as Node;
    const at = out.length;
    const [dx, dy] = offsetOf(node);
    const scrolls = walkAll(descendantsOf(node), ox + dx, oy + dy);
    const w = scrolls || EVENT_WRAPPERS[node.type] === true ? 0 : bounds(node)[0];
    if (ox + w > width) out.splice(at, 0, { node, right: ox + w });
    return scrolls;
  };
  const walkAll = (elems: readonly unknown[], ox: number, oy: number): boolean =>
    elems.reduce<boolean>((found, child) => walk(child, ox, oy) || found, false);
  walk(root, 0, 0);
  return out;
}

// The absolute origin of a node inside a tree, or null when absent.
export function locate(root: unknown, target: unknown): Vec2 | null {
  let found: Vec2 | null = null;
  const walk = (elem: unknown, ox: number, oy: number): void => {
    if (elem == null || found !== null) return;
    if (Array.isArray(elem)) {
      for (const child of elem) walk(child, ox, oy);
      return;
    }
    const node = elem as Node;
    if (node === target) {
      found = [ox, oy];
      return;
    }
    const [dx, dy] = offsetOf(node);
    for (const child of descendantsOf(node)) walk(child, ox + dx, oy + dy);
  };
  walk(root, 0, 0);
  return found;
}
