// Purpose: tambor's immutable view-node model — the vocabulary and the
//   node constructors.
// Responsibilities: the primitive types (Vec2, Color, MeasureFn, Style,
//   Handler, StretchOptions), the drawable and event node interfaces, the
//   one closed Node/Elem union (the backend primitives of transforms.ts
//   included), isGroup, deepFreeze, the default measure, and the
//   constructors (label, rectangle, roundedRectangle, path, spacer,
//   translate, button, on, checkbox, withColor, withStyle,
//   withStrokeWidth) plus the ui checkbox draw geometry.
// Rationale: openspec/specs/view-model/spec.md is the design authority; nodes are
//   frozen after construction (immutable_nodes) and label size comes
//   from an injected measure function (text_measure_injected). Split
//   from model.ts so the model stays a thin hub (tambor-272). No
//   behavior beyond the corpus.

import type { AnyDraw, RenderNode } from "./transforms.ts";
import { BUTTON_MEASURE, currentLabelMeasure } from "../label.ts";
import type { Ref } from "../refs.ts";

export type Vec2 = readonly [number, number];
export type Color = readonly number[];
export type MeasureFn = (text: string) => Vec2;

export type Style = "fill" | "stroke" | "stroke-and-fill";

// Event handlers return intents; dispatch semantics land with
// effect-dispatch/event-model. Handlers are carried as inert data here: a
// closure, a list that is the constant answer, or a ref (see fnOf).
export type Handler = ((...args: readonly unknown[]) => unknown) | readonly unknown[] | Ref;

export interface StretchOptions {
  readonly stretchWidth?: true;
  readonly stretchHeight?: true;
}

export interface Label {
  readonly type: "label";
  readonly text: string;
  readonly measure: MeasureFn;
}

export interface Rectangle {
  readonly type: "rectangle";
  readonly width: number;
  readonly height: number;
  readonly stretchWidth?: true;
  readonly stretchHeight?: true;
}

export interface RoundedRectangle {
  readonly type: "rounded-rectangle";
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly stretchWidth?: true;
  readonly stretchHeight?: true;
}

export interface PathNode {
  readonly type: "path";
  readonly points: readonly Vec2[];
}

export interface SpacerNode extends StretchOptions {
  readonly type: "spacer";
  readonly x: number;
  readonly y: number;
}

export interface TranslateNode {
  readonly type: "translate";
  readonly x: number;
  readonly y: number;
  readonly drawable: Elem;
}

export interface WithColorNode {
  readonly type: "with-color";
  readonly color: Color;
  readonly drawables: readonly Elem[];
}

export interface WithStyleNode {
  readonly type: "with-style";
  readonly style: Style;
  readonly drawables: readonly Elem[];
}

export interface WithStrokeWidthNode {
  readonly type: "with-stroke-width";
  readonly strokeWidth: number;
  readonly drawables: readonly Elem[];
}

export interface ButtonNode {
  readonly type: "button";
  readonly text: string;
  readonly onClick?: Handler;
  readonly hover?: boolean;
  readonly [BUTTON_MEASURE]?: MeasureFn;
}

/** The measure a button's box is sized with; a literal host node carries
 * none and takes the one in scope. */
export function buttonMeasure(node: ButtonNode): MeasureFn {
  return node[BUTTON_MEASURE] ?? currentLabelMeasure();
}

export interface HandlerNode {
  readonly type: "handler";
  readonly eventType: string;
  readonly handler: Handler;
  readonly drawables: readonly Elem[];
}

/**
 * Several input events answered by refs over one shared `with`, so the
 * data is written once however many events it serves. Behaves as `on`
 * for each listed event; intent interception still needs `on`.
 */
export interface HandlersNode {
  readonly type: "handlers";
  /** event type to ref; a ref here has no data of its own */
  readonly handlers: Readonly<Record<string, Ref>>;
  readonly with: unknown;
  readonly drawables: readonly Elem[];
}

export interface CheckboxNode {
  readonly type: "checkbox";
  readonly checked: boolean;
}

/** Intents are plain data: [type, ...args]. */
export type Intent = readonly unknown[];
export type IntentList = readonly Intent[];

/** An on-bubble node's function: its return replaces the child intent list. */
export type BubbleFn = (intents: IntentList) => IntentList;

export interface BubbleNode {
  readonly type: "bubble";
  readonly bubble: BubbleFn | IntentList | Ref;
  readonly drawables: readonly Elem[];
}

/** A wrap-on handler gets the default handler first (wrap_on_middleware). */
export type WrapHandler = (
  defaultHandler: (...args: readonly unknown[]) => IntentList,
  ...args: readonly unknown[]
) => IntentList;

export interface WrapNode {
  readonly type: "wrap";
  readonly eventType: string;
  readonly handler: WrapHandler | IntentList | Ref;
  readonly drawables: readonly Elem[];
}

export type Node =
  | Label
  | Rectangle
  | RoundedRectangle
  | PathNode
  | SpacerNode
  | TranslateNode
  | WithColorNode
  | WithStyleNode
  | WithStrokeWidthNode
  | ButtonNode
  | HandlerNode
  | HandlersNode
  | CheckboxNode
  | BubbleNode
  | WrapNode
  | KeyedDraw
  | RenderNode;

/** Collections are drawables too: a vector is a group, nil draws nothing (group_is_node). */
export type Elem = Node | readonly Elem[] | null | undefined;

// Array.isArray does not narrow readonly arrays, so groups get an
// explicit predicate.
export function isGroup(elem: Elem): elem is readonly Elem[] {
  return Array.isArray(elem);
}

// Recursively freeze a constructed node and its nested arrays/objects
// (immutable_nodes: nodes are frozen after construction).
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

/** A label captures the measure in scope (text_measure_injected: the
 * measure rides the node): a mount's real font metrics, else the unit
 * default. */
export function label(text: string, measure: MeasureFn = currentLabelMeasure()): Label {
  return deepFreeze({ type: "label", text, measure });
}

export function rectangle(
  width: number,
  height: number,
  stretch: StretchOptions = {},
): Rectangle {
  return deepFreeze({ type: "rectangle", width, height, ...stretch });
}

export function roundedRectangle(
  width: number,
  height: number,
  radius: number,
  stretch: StretchOptions = {},
): RoundedRectangle {
  return deepFreeze({ type: "rounded-rectangle", width, height, radius, ...stretch });
}

export function path(...points: Vec2[]): PathNode {
  return deepFreeze({ type: "path", points });
}

export function spacer(
  x: number,
  y: number,
  stretch: StretchOptions = {},
): SpacerNode {
  return deepFreeze({ type: "spacer", x, y, ...stretch });
}

export function translate(x: number, y: number, drawable: Elem): TranslateNode {
  return deepFreeze({ type: "translate", x, y, drawable });
}

export function button(text: string, onClick?: Handler): ButtonNode {
  const node: { type: "button"; text: string; onClick?: Handler; [BUTTON_MEASURE]: MeasureFn } = {
    type: "button",
    text,
    [BUTTON_MEASURE]: currentLabelMeasure(),
  };
  if (onClick !== undefined) node.onClick = onClick;
  return deepFreeze(node);
}

export function on(
  eventType: string,
  handler: Handler,
  ...drawables: readonly Elem[]
): HandlerNode {
  return deepFreeze({ type: "handler", eventType, handler, drawables });
}

export function onShared(
  data: unknown,
  handlers: Readonly<Record<string, Ref>>,
  ...drawables: readonly Elem[]
): HandlersNode {
  return deepFreeze({ type: "handlers", handlers, with: data, drawables });
}

/** The `on` node a shared node is for one event. An unlisted event gets
 * its first pair, which that event does not match, so it forwards; a
 * node with no pair is none. */
export function handlerFor(node: HandlersNode, type: string): HandlerNode | undefined {
  const eventType = Object.hasOwn(node.handlers, type) ? type : Object.keys(node.handlers)[0];
  if (eventType === undefined) return undefined;
  const handler = { ref: node.handlers[eventType]!.ref, with: node.with };
  return { type: "handler", eventType, handler, drawables: node.drawables };
}

export function checkbox(checked: boolean): CheckboxNode {
  return deepFreeze({ type: "checkbox", checked });
}

export function withColor(color: Color, ...drawables: readonly Elem[]): WithColorNode {
  return deepFreeze({ type: "with-color", color, drawables });
}

export function withStyle(style: Style, ...drawables: readonly Elem[]): WithStyleNode {
  return deepFreeze({ type: "with-style", style, drawables });
}

export function withStrokeWidth(
  strokeWidth: number,
  ...drawables: readonly Elem[]
): WithStrokeWidthNode {
  return deepFreeze({ type: "with-stroke-width", strokeWidth, drawables });
}

// The keyed render hint (add-keyed-dom-reconciliation): app-declared
// plain data riding the view tree — the key locates a previous-frame
// sibling by logical identity, the INNER drawable's Elem identity
// confirms the splice (the renderer unwraps before building). Not a
// draw type: no backend parity burden — the wrapper is renderer
// metadata, carried as frozen data like every other view fact.
export interface KeyedDraw {
  readonly type: "keyed";
  readonly key: string | number;
  // UnknownNode fallback parity: a backend that never unwraps (canvas)
  // still draws the inner drawable through its children fallback.
  readonly drawables: readonly [AnyDraw];
}

// key a node (the row's handler/translate node), not a bare group —
// groups cannot carry a field, and an already-keyed wrapper would nest
// lookups the renderer cannot resolve (keyedInner unwraps one level; a
// fresh nested wrapper never identity-matches, so the row would
// silently always-build). Both are rejected loudly at construction,
// mirroring memo's loud contract. A fresh wrapper per call:
// keyed(k, x) !== keyed(k, x) — the wrapper is never an identity
// signal, the renderer looks through it.
export function keyed(key: string | number, drawable: AnyDraw): KeyedDraw {
  const valid =
    (typeof key === "string" && key.length > 0) ||
    (typeof key === "number" && Number.isFinite(key));
  if (!valid)
    throw new TypeError(
      `keyed: key must be a non-empty string or a finite number, got ${String(key)}`,
    );
  if (Array.isArray(drawable))
    throw new TypeError(
      "keyed: groups cannot be keyed — key a node (the row's handler/translate node), not a bare group",
    );
  if (isKeyed(drawable))
    throw new TypeError(
      "keyed: already-keyed drawables cannot be re-keyed — key the row's node, not a wrapper",
    );
  // shallow freeze: the WRAPPER is fresh per call and immutable, but the
  // CALLER's node keeps its own mutability contract — corpus constructors
  // already deep-freeze their nodes, and an app-owned node (the memoized
  // keyed row whose position the view re-skins per frame) must stay
  // assignable or the keyed splice cannot move it (§5.1 focus demo).
  const wrapper = { type: "keyed", key, drawables: [drawable] } as KeyedDraw;
  Object.freeze(wrapper);
  Object.freeze(wrapper.drawables);
  return wrapper;
}

// Look through the keyed wrapper to the drawable that actually builds:
// the renderer reads the wrapper's key for lookup but builds, records
// ranges and compares identity by the INNER Elem (the wrapper is fresh
// per call and never compared by its own identity).
export function keyedInner(draw: AnyDraw): AnyDraw {
  return isKeyed(draw) ? draw.drawables[0] : draw;
}

// Is this draw a keyed wrapper? (The renderer's keyed matching checks
// this before reading child.key.)
export function isKeyed(draw: AnyDraw): draw is KeyedDraw {
  return (
    draw !== null &&
    typeof draw === "object" &&
    !Array.isArray(draw) &&
    (draw as { type?: unknown }).type === "keyed"
  );
}

// The default reconcile key extractor: read the declared `key` field —
// undefined for unkeyed children (they keep M1's positional rule).
export function declaredKey(draw: AnyDraw): string | number | undefined {
  return isKeyed(draw) ? draw.key : undefined;
}

// The ui checkbox draw: a 12 by 12 rounded square with radius 2, gray
// stroke when unchecked, and when checked a blue fill and border with a
// white check path through [2, 6], [5, 9], [10, 2] (checkbox_geometry).
const CHECK_PATH: readonly Vec2[] = [
  [2, 6],
  [5, 9],
  [10, 2],
];
const CHECKBOX_GRAY = 0.6862745098039216;
const CHECKBOX_BORDER: Color = [0.14901960784313725, 0.5254901960784314, 0.9882352941176471];
const CHECKBOX_FILL: Color = [0.2, 0.5607843137254902, 0.9882352941176471];

export function checkboxDraw(checked: boolean): Elem {
  const square = roundedRectangle(12, 12, 2);
  if (!checked) {
    return withStyle("stroke", withColor([CHECKBOX_GRAY, CHECKBOX_GRAY, CHECKBOX_GRAY], square));
  }
  return withStyle("stroke", [
    withStyle("fill", withColor(CHECKBOX_FILL, square)),
    withColor(CHECKBOX_BORDER, square),
    translate(
      0,
      1,
      withStrokeWidth(1.5, withColor([0, 0, 0, 0.3], path(...CHECK_PATH))),
    ),
    withStrokeWidth(1.5, withColor([1, 1, 1], path(...CHECK_PATH))),
  ]);
}

