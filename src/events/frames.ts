/**
 * Purpose: the frames of the transform and clip wrappers — one mapping
 *   shared by the event router and the touch slop layer.
 * Responsibilities: intoFrame and outOfFrame carry a point across a
 *   translate, scale or rotate wrapper; insideClip tests a point against
 *   a scissor rect.
 * Rationale: openspec/specs/event-model/spec.md coords_translated and
 *   scissor_clips_pointer. The mappings match the backends: scale and
 *   rotate act about the wrapper origin, the clip rect is half-open.
 */

import type { TranslateNode, Vec2 } from "../views/model.ts";
import type { RotateNode, ScaleNode, ScissorNode } from "../views/transforms.ts";

export type TransformNode = TranslateNode | ScaleNode | RotateNode;
/** The wrappers that change what a pointer position means below them. */
export type FrameNode = TransformNode | ScissorNode;

function turn(x: number, y: number, theta: number): Vec2 {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return [x * cos - y * sin, x * sin + y * cos];
}

/** A point of the wrapper's frame as its children see it; non-finite under a zero scale. */
export function intoFrame(node: TransformNode, [x, y]: Vec2): Vec2 {
  switch (node.type) {
    case "translate":
      return [x - node.x, y - node.y];
    case "scale":
      return [x / node.x, y / node.y];
    case "rotate":
      return turn(x, y, -node.theta);
  }
}

/** A point of the children's frame in the wrapper's own: the inverse of intoFrame. */
export function outOfFrame(node: TransformNode, [x, y]: Vec2): Vec2 {
  switch (node.type) {
    case "translate":
      return [x + node.x, y + node.y];
    case "scale":
      return [x * node.x, y * node.y];
    case "rotate":
      return turn(x, y, node.theta);
  }
}

export function insideClip(node: ScissorNode, [x, y]: Vec2): boolean {
  return x >= node.x && x < node.x + node.width && y >= node.y && y < node.y + node.height;
}
