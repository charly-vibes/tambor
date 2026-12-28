// Purpose: the hit-slop layer of the event router — on touch, a hit
//   target smaller than 44 by 44 receives pointer events inside a 44 by
//   44 region centred on it, without changing its drawn size or its
//   layout bounds, and overlapping slop regions resolve to the target
//   whose centre is nearest the touch point.
// Responsibilities: touchTargets(elem) scans the interactive targets of
//   a tree with their screen origins and the wrappers above them;
//   slopRegion computes the padded hit region; pickTarget resolves
//   reachability, containment and nearest centre;
//   slopDispatch(elem, event, profile) routes touch pointer events
//   through the slop layer and passes everything else to the plain
//   dispatcher.
// Rationale: openspec/specs/ui-mobile/spec.md hit_slop and slop_resolves_overlap are
//   the design authority. The 44-by-44 minimum and the unchanged drawn
//   size are hit_slop's own words (the per-axis maximum matches the
//   host query in app/touch.ts, which draws nothing). Delivery mirrors
//   event.model's terminal delivery for the winning target — the
//   drawn-bounds gate of dispatch is replaced by the slop-region gate,
//   which is exactly what hit_slop states — a list or ref handler is
//   resolved as the router resolves it, and the handler receives
//   the local position first and the event object second
//   (local_pos_passed, with the additive event argument per the K5
//   ruling). Ties in the nearest-centre rule resolve to the first
//   target in tree order, deterministically. Transforms, clips and tags
//   outside the node union behave as in the router, whose mapping
//   (events/frames.ts) and rejection are used here: the region pads the
//   target's box as it appears on screen, the handler sees its own
//   frame, and a scissor that excludes the touch — or all of the target
//   — makes the target unreachable. No behavior beyond the corpus.

import {
  bounds,
  children,
  isElem,
  type ButtonNode,
  type Elem,
  type HandlerNode,
  type HandlersNode,
  type Node,
  type Vec2,
} from "../views/model.ts";
import { dispatch, rejectTag, type RouterProfile } from "../events/dispatch.ts";
import { handlerFor } from "../views/nodes.ts";
import { fnOf, type RefHost } from "../refs.ts";
import { insideClip, intoFrame, outOfFrame, type FrameNode } from "../events/frames.ts";
import type { IntentList } from "../events/bubble.ts";
import type { TamborEvent } from "../events/event.ts";
import { MIN_TARGET } from "../app/touch.ts";

// The slop minimum (ui.mobile.hit_slop), the same number the host
// target-size query enforces.
export const SLOP_TARGET = MIN_TARGET;

// The pointer kinds the slop router reroutes; every other event goes
// through the plain dispatcher untouched.
const POINTER_KINDS: readonly string[] = [
  "mouse-down",
  "mouse-up",
  "mouse-move",
  "scroll",
  "drop",
];

// One interactive target: a button or handler node, where its own
// [0, 0] lands on screen, and the transform and clip wrappers above it,
// outermost first.
export interface TouchTarget {
  readonly node: ButtonNode | HandlerNode | HandlersNode;
  readonly origin: Vec2;
  readonly frames: readonly FrameNode[];
}

function isFrame(node: Node): node is FrameNode {
  const { type } = node;
  return type === "translate" || type === "scale" || type === "rotate" || type === "scissor";
}

/** A point of the frame below `frames`, on screen. */
function toScreen(frames: readonly FrameNode[], point: Vec2): Vec2 {
  return frames.reduceRight<Vec2>(
    (p, frame) => (frame.type === "scissor" ? p : outOfFrame(frame, p)),
    point,
  );
}

/**
 * A screen position in the frame below `frames`, as the router would
 * hand it down; null when a clip excludes it or a zero scale leaves no
 * position.
 */
function toLocal(frames: readonly FrameNode[], pos: Vec2): Vec2 | null {
  let p = pos;
  for (const frame of frames) {
    if (frame.type !== "scissor") p = intoFrame(frame, p);
    else if (!insideClip(frame, p)) return null;
  }
  return Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
}

/** Does the node itself take a touch? A handlers node does only with a pair. */
function isTarget(node: Node): node is TouchTarget["node"] {
  if (node.type === "handlers") return Object.keys(node.handlers).length > 0;
  return node.type === "button" || node.type === "handler";
}

// Every interactive target of a tree, in tree order. A tag outside the
// node union is the router's: thrown under strict, skipped under
// membrane.
export function touchTargets(
  elem: unknown,
  profile: RouterProfile = "strict",
): readonly TouchTarget[] {
  const out: TouchTarget[] = [];
  const walk = (e: unknown, frames: readonly FrameNode[]): void => {
    if (e == null) return;
    if (Array.isArray(e)) {
      for (const child of e) walk(child, frames);
      return;
    }
    const node = e as Node;
    if (!isElem(node)) {
      rejectTag(String((e as { type?: unknown }).type), profile);
      return;
    }
    if (isTarget(node)) {
      out.push({ node, origin: toScreen(frames, [0, 0]), frames });
    }
    const below = isFrame(node) ? [...frames, node] : frames;
    for (const child of children(node)) walk(child, below);
  };
  walk(elem, []);
  return out;
}

// The padded hit region of a target: a 44-by-44 box centred on the
// drawn-bounds centre, widened where the drawn size already exceeds
// 44 on an axis. The drawn size and the layout bounds of the node
// itself are never changed (hit_slop).
export interface SloRegion {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** The screen box of a rect given in the frame below `frames`. */
function screenBox(
  frames: readonly FrameNode[],
  x: number,
  y: number,
  w: number,
  h: number,
): SloRegion {
  const corners = [
    toScreen(frames, [x, y]),
    toScreen(frames, [x + w, y]),
    toScreen(frames, [x, y + h]),
    toScreen(frames, [x + w, y + h]),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

/** False when a scissor above the target leaves none of it on screen. */
function onScreen(target: TouchTarget): boolean {
  const [w, h] = bounds(target.node);
  return target.frames.every((frame, i) => {
    if (frame.type !== "scissor") return true;
    const box = screenBox(target.frames, 0, 0, w, h);
    const above = target.frames.slice(0, i);
    const clip = screenBox(above, frame.x, frame.y, frame.width, frame.height);
    return (
      box.minX < clip.maxX && box.maxX > clip.minX && box.minY < clip.maxY && box.maxY > clip.minY
    );
  });
}

export function slopRegion(target: TouchTarget): SloRegion {
  const [w, h] = bounds(target.node);
  const box = screenBox(target.frames, 0, 0, w, h);
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const halfW = Math.max(box.maxX - box.minX, SLOP_TARGET) / 2;
  const halfH = Math.max(box.maxY - box.minY, SLOP_TARGET) / 2;
  return {
    minX: cx - halfW,
    minY: cy - halfH,
    maxX: cx + halfW,
    maxY: cy + halfH,
  };
}

// The reachable target whose slop region contains the point and whose
// centre is nearest to it (slop_resolves_overlap); ties resolve to the
// first target in tree order. Null when no region contains the point.
export function pickTarget(
  targets: readonly TouchTarget[],
  pos: Vec2,
): TouchTarget | null {
  let best: TouchTarget | null = null;
  let bestD2 = Infinity;
  for (const target of targets) {
    const r = slopRegion(target);
    if (pos[0] < r.minX || pos[0] > r.maxX || pos[1] < r.minY || pos[1] > r.maxY) {
      continue;
    }
    if (toLocal(target.frames, pos) === null || !onScreen(target)) continue;
    const dx = pos[0] - (r.minX + r.maxX) / 2;
    const dy = pos[1] - (r.minY + r.maxY) / 2;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      best = target;
      bestD2 = d2;
    }
  }
  return best;
}

// Deliver the mapped pointer event to the winning target: the same
// terminal delivery event.model gives a matching handler or button,
// with the drawn-bounds gate replaced by the slop-region gate. A
// handler whose event type does not match forwards to its children, as
// up_handler_descends does without the bounds gate.
function deliver(
  target: TouchTarget,
  event: TamborEvent,
  profile: RouterProfile,
  refs: RefHost | undefined,
): IntentList {
  // pickTarget only returns targets the position reaches
  const local = toLocal(target.frames, event.pos ?? [0, 0])!;
  /** a handlers node is a target only when it has a pair */
  const node = target.node.type === "handlers" ? handlerFor(target.node, event.type)! : target.node;
  if (node.type === "button") {
    return node.onClick ? ((fnOf(node.onClick, refs)(local) as IntentList | undefined) ?? []) : [];
  }
  const below = () => dispatch(node.drawables, { ...event, pos: local }, profile, refs);
  if (node.eventType !== event.type) return below();
  const result = fnOf(node.handler, refs, below)(local, event);
  return result == null ? [] : (result as IntentList);
}

// Route an event through the slop layer: touch pointer events resolve
// their target by slop region and nearest centre; every other event —
// mouse input, keys, anything without the touch pointer type — goes
// through the plain dispatcher unchanged.
export function slopDispatch(
  elem: unknown,
  event: TamborEvent,
  profile: RouterProfile = "strict",
  refs?: RefHost,
): IntentList {
  if (event.pointerType === "touch" && POINTER_KINDS.includes(event.type)) {
    const winner = pickTarget(touchTargets(elem, profile), event.pos ?? [0, 0]);
    if (winner === null) return [];
    return deliver(winner, event, profile, refs);
  }
  return dispatch(elem as Elem, event, profile, refs);
}
