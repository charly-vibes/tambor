// Purpose: the backend.render primitives of the node union —
//   text-selection, text-cursor, image, arc, plus the transform/clip
//   wrappers rotate, scale and scissor — and the AnyDraw target type
//   that adds unknown host nodes to Elem.
// Responsibilities: the frozen node constructors and their types; the
//   UnknownNode shape whose children a backend falls back to drawing
//   (primitive_set's unknown-node rule); AnyDraw as the draw target.
// Rationale: openspec/specs/backend-render/spec.md is the design authority —
//   primitive_set names exactly these primitives ("label, text-
//   selection, text-cursor, image, rectangle and rounded rectangle in
//   stroke or fill, path, arc, translate, rotate, scale, color, style,
//   stroke width and scissor, and unknown node types fall back to
//   drawing their children"). The view model's label/rectangle/
//   rounded-rectangle/path/translate/color/style/stroke-width nodes
//   already exist in src/views/model.ts; these are the remainder, kept
//   apart from it because backend.render — not view.model — pins their
//   semantics. Nodes are frozen after construction like the view
//   model's (immutable_nodes). No behavior beyond the corpus.

import { type Elem } from "./model.ts";
import type { ImageBuffer } from "./image-buffer.ts";

export interface TextSelection {
  readonly type: "text-selection";
  readonly width: number;
  readonly height: number;
}

export interface TextCursor {
  readonly type: "text-cursor";
  readonly height: number;
}

export interface ImageNode {
  readonly type: "image";
  readonly width: number;
  readonly height: number;
  readonly data?: ImageBuffer | undefined;
}

/** A named canvas layer as data: the host finds the data behind the id
 * and draws it with the layer of that name. */
export interface CanvasLayerNode {
  readonly type: "canvas-layer";
  readonly draw: string;
  readonly width: number;
  readonly height: number;
  readonly data: unknown;
}

/** The host's pixels for a named layer node. */
export type LayerRaster = (node: CanvasLayerNode) => ImageBuffer;

/** A host with no layers: every name is unknown. */
export const noLayers: LayerRaster = (node) => {
  throw new Error(`unknown layer: ${node.draw}`);
};

export interface ArcNode {
  readonly type: "arc";
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly start: number;
  readonly end: number;
}

export interface RotateNode {
  readonly type: "rotate";
  readonly theta: number;
  readonly drawables: readonly AnyDraw[];
}

export interface ScaleNode {
  readonly type: "scale";
  readonly x: number;
  readonly y: number;
  readonly drawables: readonly AnyDraw[];
}

export interface ScissorNode {
  readonly type: "scissor";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly drawables: readonly AnyDraw[];
}

export type RenderNode =
  | TextSelection
  | TextCursor
  | ImageNode
  | CanvasLayerNode
  | ArcNode
  | RotateNode
  | ScaleNode
  | ScissorNode;

// An unrecognized node type: unknown nodes fall back to drawing their
// children (primitive_set).
export interface UnknownNode {
  readonly type: string;
  readonly drawables?: readonly AnyDraw[] | undefined;
}

/** The draw target: the closed Elem union, unknown nodes and groups holding them. */
export type AnyDraw = Elem | UnknownNode | readonly AnyDraw[] | null | undefined;

function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") Object.freeze(value);
  return value;
}

// The selected-text highlight: a filled rect behind text.
export function textSelection(width: number, height: number): TextSelection {
  return freeze({ type: "text-selection", width, height });
}

// The caret: a one-cell-wide vertical bar.
export function textCursor(height: number): TextCursor {
  return freeze({ type: "text-cursor", height });
}

// An image primitive: paints its buffer when given, a checkerboard
// pattern otherwise.
export function image(
  width: number,
  height: number,
  data?: ImageBuffer,
): ImageNode {
  const node: { type: "image"; width: number; height: number; data?: ImageBuffer } = {
    type: "image",
    width,
    height,
  };
  if (data !== undefined) node.data = data;
  return freeze(node);
}

export function canvasLayerNode(draw: string, width: number, height: number, data: unknown): CanvasLayerNode {
  return freeze({ type: "canvas-layer", draw, width, height, data });
}

export function arc(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
): ArcNode {
  return freeze({ type: "arc", cx, cy, radius, start, end });
}

/**
 * The wrappers freeze their own child list, not the children: bounds are
 * memoised per frozen node (immutable_nodes).
 */
export function rotate(theta: number, ...drawables: readonly AnyDraw[]): RotateNode {
  return freeze({ type: "rotate", theta, drawables: freeze(drawables) });
}

export function scale(x: number, y: number, ...drawables: readonly AnyDraw[]): ScaleNode {
  return freeze({ type: "scale", x, y, drawables: freeze(drawables) });
}

export function scissor(
  x: number,
  y: number,
  width: number,
  height: number,
  ...drawables: readonly AnyDraw[]
): ScissorNode {
  return freeze({ type: "scissor", x, y, width, height, drawables: freeze(drawables) });
}
