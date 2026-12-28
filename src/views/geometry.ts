// Purpose: the pure geometry queries of tambor's view-node model.
// Responsibilities: origin, bounds (total over the node union via
//   groupBounds; a tag outside it is sized from its drawables, as the
//   backends draw it), width, height, children, setWidth, setHeight and
//   makeNode — each dispatching per node type through a table so no
//   function carries the whole vocabulary.
// Rationale: openspec/specs/view-model/spec.md is the design authority; bounds are
//   pure functions (bounds_total, container_bounds_max), containers
//   reduce to the max of child origin plus size (container_bounds_max),
//   and set_size_single_child governs setWidth/setHeight. Split from
//   model.ts so the model stays a thin hub (tambor-272). bounds() is
//   memoised in a WeakMap keyed on immutable nodes (tambor-54j.2) —
//   nodes are deep-frozen at construction (immutable_nodes) so their
//   bounds never change; the memo is semantics-invisible (identical
//   outputs, tests/view-bounds-memo.test.ts) and private to this module
//   (no public API change). No behavior beyond the corpus.

import {
  isGroup,
  deepFreeze,
  keyed,
  keyedInner,
  translate,
  withColor,
  withStyle,
  withStrokeWidth,
  on,
  checkbox,
  checkboxDraw,
  buttonMeasure,
  type ButtonNode,
  type BubbleNode,
  type Color,
  type Elem,
  type Handler,
  type MeasureFn,
  type Node,
  type Style,
  type Vec2,
  type WrapNode,
} from "./nodes.ts";
import { own } from "./own.ts";
import type { ArcNode, ImageNode, RotateNode, ScaleNode, ScissorNode } from "./transforms.ts";

/** Each table `satisfies` the closed union; lookup is by string for foreign nodes. */
type Handler1 = (n: Node) => Vec2;

const atZero = (): Vec2 => [0, 0];

// origin_default: [0, 0] except for Translate and other explicitly
// offset types.
const ORIGINS: Readonly<Record<string, Handler1>> = {
  "label": atZero,
  "rectangle": atZero,
  "rounded-rectangle": atZero,
  "path": atZero,
  "spacer": atZero,
  "translate": (n) => [(n as { x: number }).x, (n as { y: number }).y],
  "with-color": atZero,
  "with-style": atZero,
  "with-stroke-width": atZero,
  "button": atZero,
  "handler": atZero, "handlers": atZero,
  "checkbox": atZero,
  "bubble": atZero,
  "wrap": atZero,
  // backend-side primitives (backend.render): scissor's x/y place the
  // clip rect, not its children, so its origin stays [0, 0].
  "text-selection": atZero,
  "text-cursor": atZero,
  "image": atZero, "canvas-layer": atZero,
  "arc": atZero,
  "rotate": atZero,
  "scale": atZero,
  "scissor": atZero,
  // keyed wrapper (add-keyed-dom-reconciliation): transparent — the
  // key is metadata, origin reads through to the inner node.
  "keyed": (n) => origin(keyedInner(n) as Elem),
} satisfies Record<Node["type"], Handler1>;

// The top left corner of an elem's bounds (origin_default: [0, 0]
// except for Translate and other explicitly offset types).
export function origin(elem: Elem): Vec2 {
  if (elem == null || isGroup(elem)) return [0, 0];
  const f = own(ORIGINS, elem.type);
  return f === undefined ? [0, 0] : f(elem);
}

// Bounds of a group: max over children of origin plus size, starting
// from [0, 0] (container_bounds_max).
function groupBounds(elems: readonly Elem[]): Vec2 {
  let w = 0;
  let h = 0;
  for (const elem of elems) {
    const [ox, oy] = origin(elem);
    const [ew, eh] = bounds(elem);
    w = Math.max(w, ox + ew);
    h = Math.max(h, oy + eh);
  }
  return [w, h];
}

// Membrane semantics: the max coordinate on each axis.
function pathBounds(n: Node): Vec2 {
  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of (n as { points: readonly Vec2[] }).points) {
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [maxX, maxY];
}

/** The children of every wrapper that holds a `drawables` list. */
const drawablesOf = (n: Node): readonly Elem[] => (n as { drawables: readonly Elem[] }).drawables;

const groupSize = (n: Node): Vec2 => groupBounds(drawablesOf(n));

const sizeFields = (n: Node): Vec2 => [(n as ImageNode).width, (n as ImageNode).height];

/**
 * The far corner of the children's box rotated by theta (radians) about
 * the origin, floored at 0 on each axis (bounds_total).
 */
function rotatedSize(n: Node): Vec2 {
  const [w, h] = groupSize(n);
  const cos = Math.cos((n as RotateNode).theta);
  const sin = Math.sin((n as RotateNode).theta);
  return [
    Math.max(0, w * cos) + Math.max(0, -h * sin),
    Math.max(0, w * sin) + Math.max(0, h * cos),
  ];
}

/** The scaled far corner of the children's box, floored at 0. */
function scaledSize(n: Node): Vec2 {
  const [w, h] = groupSize(n);
  const { x, y } = n as ScaleNode;
  return [Math.max(0, w * x), Math.max(0, h * y)];
}

// The corpus button_bounds — label bounds plus 12 on each axis, floored
// at 44 per axis (ui.mobile.mobile_first touch floor applied to what
// the visitor sees; add-demo-visual-polish D2, tambor-8cu). geometry
// owns the formula; dom-painters imports it so laid-out == rendered ==
// hit-tested geometry.
export function buttonBounds(labelBounds: Vec2): Vec2 {
  const [w, h] = labelBounds;
  return [Math.max(w + 12, 44), Math.max(h + 12, 44)];
}

// The [width, height] of an elem's bounds with respect to its origin.
const SIZES: Readonly<Record<string, Handler1>> = {
  "label": (n) => (n as { measure: MeasureFn }).measure((n as { text: string }).text),
  "rectangle": sizeFields,
  "rounded-rectangle": sizeFields,
  "path": pathBounds,
  "spacer": (n) => [(n as { x: number }).x, (n as { y: number }).y],
  "text-selection": sizeFields,
  // the caret is a one-unit-wide vertical bar
  "text-cursor": (n) => [1, (n as { height: number }).height],
  "image": sizeFields, "canvas-layer": sizeFields,
  // the far corner of the circle's box
  "arc": (n) => {
    const { cx, cy, radius } = n as ArcNode;
    return [Math.max(0, cx + radius), Math.max(0, cy + radius)];
  },
  "rotate": rotatedSize,
  "scale": scaledSize,
  // the far corner of the clip rect: children are clipped to it
  "scissor": (n) => {
    const { x, y, width, height } = n as ScissorNode;
    return [Math.max(0, x + width), Math.max(0, y + height)];
  },
  "translate": (n) => {
    // child-bounds: origin plus bounds of the drawable.
    const d = (n as { drawable: Elem }).drawable;
    const [ox, oy] = origin(d);
    const [w, h] = bounds(d);
    return [ox + w, oy + h];
  },
  "with-color": groupSize,
  "with-style": groupSize,
  "with-stroke-width": groupSize,
  "handler": groupSize, "handlers": groupSize,
  "bubble": groupSize,
  "wrap": groupSize,
  "button": (n) => {
    // button_bounds: label bounds + 12, floored at 44 per axis
    // (buttonBounds — the shared formula).
    const node = n as ButtonNode;
    return buttonBounds(buttonMeasure(node)(node.text));
  },
  "checkbox": (n) => groupBounds([checkboxDraw((n as { checked: boolean }).checked)]),
  // keyed wrapper: transparent — bounds read through to the inner node.
  "keyed": (n) => bounds(keyedInner(n) as Elem),
} satisfies Record<Node["type"], Handler1>;

/** Compute (no cache read): the bounds_total reduction per node type; a
 * foreign node's box is that of the drawables a backend falls back to
 * drawing (backend-render primitive_set), [0, 0] with none. */
function computeBounds(elem: Node): Vec2 {
  const f = own(SIZES, elem.type);
  if (f !== undefined) return f(elem);
  const foreign = elem as { readonly drawables?: readonly Elem[] };
  return groupBounds(foreign.drawables ?? []);
}

// Carve-out (pure memo): WeakMap memoisation of bounds() on the node object
// (tambor-54j.2). Freshness guard: only frozen nodes are cached — every
// constructor deep-freezes (immutable_nodes), so frozen == immutable;
// an unfrozen (mutable) surface bypasses the cache so in-place
// mutation stays visible. IMMUTABLE_VERIFIED records already-probed
// nodes so the frozenness check (O(own props) — significant on large
// frozen groups) runs once per node, not on every call.
const BOUNDS_CACHE = new WeakMap<object, Vec2>();
const IMMUTABLE_VERIFIED = new WeakSet<object>();

function cacheable(elem: object): boolean {
  if (IMMUTABLE_VERIFIED.has(elem)) return true;
  if (Object.isFrozen(elem)) {
    IMMUTABLE_VERIFIED.add(elem);
    return true;
  }
  return false;
}

// The [width, height] of an elem's bounds with respect to its origin
// (bounds_total: finite and non-negative for every node, nil is
// [0, 0]). Repeat calls on the same immutable node return the cached
// value; the memo is invisible to results and dispatch.
export function bounds(elem: Elem): Vec2 {
  if (elem == null) return [0, 0];
  if (cacheable(elem)) {
    const cached = BOUNDS_CACHE.get(elem);
    if (cached !== undefined) return cached;
  }
  const computed = isGroup(elem) ? groupBounds(elem) : computeBounds(elem);
  if (cacheable(elem)) BOUNDS_CACHE.set(elem, computed);
  return computed;
}

/**
 * Type guard for the Elem union (tambor#1): true exactly for every node
 * type of the union and (possibly nested) arrays of them. Unknown
 * foreign nodes are excluded.
 */
export function isElem(view: unknown): view is Elem {
  if (Array.isArray(view)) return view.every(isElem);
  return isElemNode(view);
}

function isElemNode(view: unknown): boolean {
  if (typeof view !== "object" || view === null) return false;
  if (!("type" in view) || typeof view.type !== "string") return false;
  return Object.hasOwn(SIZES, view.type);
}

export function width(elem: Elem): number {
  return bounds(elem)[0];
}

export function height(elem: Elem): number {
  return bounds(elem)[1];
}

type ChildrenFn = (n: Node) => readonly Elem[];

const noChildren = (): readonly Elem[] => [];

// group_is_node: a vector's children are its elements, nil is empty.
const CHILDREN: Readonly<Record<string, ChildrenFn>> = {
  "label": noChildren,
  "rectangle": noChildren,
  "rounded-rectangle": noChildren,
  "path": noChildren,
  "spacer": noChildren,
  "button": noChildren,
  "text-selection": noChildren,
  "text-cursor": noChildren,
  "image": noChildren, "canvas-layer": noChildren,
  "arc": noChildren,
  "rotate": drawablesOf,
  "scale": drawablesOf,
  "scissor": drawablesOf,
  "translate": (n) => [(n as { drawable: Elem }).drawable],
  "with-color": drawablesOf,
  "with-style": drawablesOf,
  "with-stroke-width": drawablesOf,
  "handler": drawablesOf, "handlers": drawablesOf,
  "bubble": drawablesOf,
  "wrap": drawablesOf,
  "checkbox": (n) => [checkboxDraw((n as { checked: boolean }).checked)],
  // keyed wrapper: its one child is the inner drawable, like translate
  "keyed": (n) => [keyedInner(n) as Elem],
} satisfies Record<Node["type"], ChildrenFn>;

// Sub elements of an elem (group_is_node: a vector's children are its
// elements, nil is empty).
export function children(elem: Elem): readonly Elem[] {
  if (elem == null) return [];
  if (isGroup(elem)) return elem;
  const f = own(CHILDREN, elem.type);
  if (f === undefined) throw new Error(`unreachable node type: ${elem.type}`);
  return f(elem);
}

// setWidth/setHeight (set_size_single_child): on the handler wrapper
// they succeed only when it has exactly one child and otherwise throw;
// they delegate to the child. Sizeable nodes assoc the new size and
// return a new node; everything else throws.
export function setWidth(elem: Elem, newWidth: number): Elem {
  return setSize(elem, "width", "x", newWidth);
}

export function setHeight(elem: Elem, newHeight: number): Elem {
  return setSize(elem, "height", "y", newHeight);
}

function setSize(elem: Elem, sizeKey: "width" | "height", spacerKey: "x" | "y", v: number): Elem {
  if (elem == null || isGroup(elem)) throw new Error(`can't set ${sizeKey}`);
  switch (elem.type) {
    case "rectangle":
    case "rounded-rectangle":
      return deepFreeze({ ...elem, [sizeKey]: v });
    case "spacer":
      return deepFreeze({ ...elem, [spacerKey]: v });
    case "handler": case "handlers": {
      if (elem.drawables.length !== 1) throw new Error(`can't set ${sizeKey}`);
      return deepFreeze({
        ...elem,
        drawables: [setSize(elem.drawables[0], sizeKey, spacerKey, v)],
      });
    }
    default:
      throw new Error(`can't set ${sizeKey}`);
  }
}

// Rebuild a node with new children, for generic traversal (make_node_roundtrip).
export function makeNode(elem: Elem, newChildren: readonly Elem[]): Elem {
  if (elem == null) {
    if (newChildren.length !== 0) throw new Error("can't add children to nil");
    return elem;
  }
  if (isGroup(elem)) return deepFreeze([...newChildren]);
  const rebuild = own(REBUILDERS, elem.type);
  if (rebuild === undefined) throw new Error(`unreachable node type: ${elem.type}`);
  return rebuild(elem, newChildren);
}

type Rebuilder = (elem: Node, newChildren: readonly Elem[]) => Elem;

type Redrawn = RotateNode | ScaleNode | ScissorNode | BubbleNode | WrapNode;

/** Wrappers with no constructor to go through: only the children change. */
const withDrawables: Rebuilder = (e, cs) => deepFreeze({ ...(e as Redrawn), drawables: [...cs] });

// Leaf nodes hold no children; the wrapper nodes rebuild through
// their constructor.
const REBUILDERS: Readonly<Record<string, Rebuilder>> = {
  "translate": (e, cs) => {
    if (cs.length !== 1) throw new Error("translate holds exactly one drawable");
    return translate((e as { x: number }).x, (e as { y: number }).y, cs[0]);
  },
  "with-color": (e, cs) => withColor((e as { color: Color }).color, ...cs),
  "with-style": (e, cs) => withStyle((e as { style: Style }).style, ...cs),
  "with-stroke-width": (e, cs) => withStrokeWidth((e as { strokeWidth: number }).strokeWidth, ...cs),
  "handler": (e, cs) => on((e as { eventType: string }).eventType, (e as { handler: Handler }).handler, ...cs),
  "checkbox": (e) => checkbox((e as { checked: boolean }).checked),
  "label": leaf,
  "rectangle": leaf,
  "rounded-rectangle": leaf,
  "path": leaf,
  "spacer": leaf,
  "button": leaf,
  "text-selection": leaf,
  "text-cursor": leaf,
  "image": leaf, "canvas-layer": leaf,
  "arc": leaf,
  "rotate": withDrawables,
  "scale": withDrawables,
  "scissor": withDrawables,
  "bubble": withDrawables,
  "wrap": withDrawables, "handlers": withDrawables,
  // keyed wrapper: rebuild through the constructor so the fresh node
  // stays frozen plain data (make_node_roundtrip).
  "keyed": (e, cs) => {
    if (cs.length !== 1) throw new Error("keyed holds exactly one drawable");
    return keyed((e as { key: string | number }).key, cs[0]!);
  },
} satisfies Record<Node["type"], Rebuilder>;

function leaf(elem: Node, newChildren: readonly Elem[]): Elem {
  if (newChildren.length !== 0) {
    throw new Error(`${elem.type} holds no children`);
  }
  return elem;
}

