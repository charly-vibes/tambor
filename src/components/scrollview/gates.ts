/**
 * Purpose: the scrollable region as data — the clip and wheel gates and
 *   the clamped offset updates shared by scrollview and virtual list.
 * Responsibilities: wheelIntents (wheel_updates_offset); dragScrollf
 *   (touch_drag_scrolls); gated — content translated by the negated
 *   offset behind the clip (clip_events) and wheel
 *   (wheel_defers_to_children) wrap refs; gateRefs, the meanings of
 *   those names, installed through scrollbarRefs.
 * Rationale: openspec/specs/components-scrollview/spec.md is the design
 *   authority; openspec/changes/archive/2026-12-27-portable-handlers requires that a view
 *   holds no closure, so every function here is a ref.
 */

import { defref, type Ref, type RefMap } from "../../refs.ts";
import { translate, type Elem, type IntentList, type Vec2 } from "../../views/model.ts";
import { wrapOn } from "../../events/bubble.ts";
import type { Path } from "../../effects/paths.ts";
import { clampScalar, scrollMax } from "./geometry.ts";

/** The update wheel and drag share: it reads the stored offset and adds
 * the delta within the range, so a stale stored value snaps back
 * (stale_offset_snaps). */
const step = defref("scroll/step", ({ max, delta }: { max: Vec2; delta: Vec2 }) =>
  (old: unknown): Vec2 => {
    const o = old as Vec2;
    return [clampScalar(o[0] + delta[0], max[0]), clampScalar(o[1] + delta[1], max[1])];
  });

/** Wheel scrolling: when the clamped new offset differs from the current
 * one on either axis, an update sets both axes to clamp(old + delta);
 * when both are unchanged, nothing is returned (wheel_updates_offset). */
export function wheelIntents(
  offset: Vec2,
  delta: Vec2,
  total: Vec2,
  viewport: Vec2,
  $offset: Path,
): IntentList {
  const max = scrollMax(total, viewport);
  const changed =
    clampScalar(offset[0] + delta[0], max[0]) !== offset[0] ||
    clampScalar(offset[1] + delta[1], max[1]) !== offset[1];
  if (!changed) return [];
  return [["update", $offset, step({ max, delta })]];
}

const touchDrag = defref("scroll/drag", ({ max, $offset }: { max: Vec2; $offset: Path }) =>
  (delta: Vec2): IntentList => [["update", $offset, step({ max, delta })]]);

/** Touch dragging: a one-finger drag over content without a handler for
 * the gesture scrolls by the drag delta, clamped to the range
 * (touch_drag_scrolls). The ref is what start-scroll stores. */
export function dragScrollf(total: Vec2, viewport: Vec2, $offset: Path): Ref {
  return touchDrag({ max: scrollMax(total, viewport), $offset });
}

/** Hit test half-open like the event model (hit_half_open). */
function outside(pos: Vec2 | undefined, viewport: Vec2): boolean {
  const [x, y] = pos ?? [0, 0];
  return x < 0 || x >= viewport[0] || y < 0 || y >= viewport[1];
}

/** Content outside the viewport receives no pointer events (clip_events). */
const clip = defref("scroll/clip", (viewport: Vec2) =>
  (defaultHandler: () => IntentList, pos?: Vec2): IntentList =>
    outside(pos, viewport) ? [] : defaultHandler());

interface Region {
  readonly viewport: Vec2;
  readonly offset: Vec2;
  readonly total: Vec2;
  readonly $offset: Path;
}

/** The clip gate first, then the child intents when non-empty so that a
 * nested scrollview wins, otherwise the wheel update built from the delta
 * the scroll event carries; without a delta the event is not a wheel
 * gesture (tambor-gov). */
const wheel = defref("scroll/wheel", ({ viewport, offset, total, $offset }: Region) =>
  (defaultHandler: () => IntentList, pos?: Vec2, event?: { delta?: Vec2 }): IntentList => {
    if (outside(pos, viewport)) return [];
    const child = defaultHandler();
    if (child.length > 0) return child;
    const delta = event?.delta;
    return delta === undefined ? [] : wheelIntents(offset, delta, total, viewport, $offset);
  });

export const gateRefs: RefMap = { ...step.refs, ...touchDrag.refs, ...clip.refs, ...wheel.refs };

/** The pointer kinds the clip gates besides scroll. */
const CLIP_KINDS = ["mouse-down", "mouse-up", "mouse-move", "drop"] as const;

/** The body translated by the negated offset behind the gates. */
export function gated(region: Region, body: Elem): Elem {
  const clipped = clip(region.viewport);
  return wrapOn(
    [...CLIP_KINDS.map((kind) => [kind, clipped] as const), ["scroll", wheel(region)] as const],
    translate(-region.offset[0], -region.offset[1], body),
  );
}
