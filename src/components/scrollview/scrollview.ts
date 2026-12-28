// Purpose: the scrollview component — a clipped, scrollable content
//   container scrolled by wheel, touch drag and scrollbar drags
//   (components.scrollview).
// Responsibilities: the scrollview component with props offset
//   (default [0, 0]), scroll-bounds ([w, h]) and body; the view
//   assembly — the gated body (gates.ts) and the conditional scrollbars;
//   the momentum frames as a pure function of its inputs.
// Rationale: openspec/specs/components-scrollview/spec.md is the design authority.
//   The stored offset is never clamped at render — a stale offset after
//   a resize renders as-is and snaps back at the next scroll update
//   (stale_offset_snaps) — and the wheel update reads the stored offset
//   through the update effect (gates.ts), so the snap is a clamp against
//   the stored value (wheel_updates_offset, range_formula).
//
//   Corpus gap, reported to the orchestrator rather than improvised:
//   the landed event model's scroll event carries a position but no
//   wheel delta and no pointer type (openspec/specs/event-model/spec.md defines no
//   delta field, and handlers receive only the position), so nothing in
//   the corpus says how a wheel delta or a one-finger gesture reaches
//   the scrollview through dispatch. wheelIntents, dragScrollf and
//   momentumFrames therefore take their inputs as plain data — exactly
//   the spec rows' generators — and the event-side plumbing (delta and
//   pointerType transport) is the backend-render / app-toplevel
//   integration's to define. The integration side is now defined for
//   the SPA surface (tambor-gov): its wheel listener forwards the raw
//   deltas on the scroll event's delta field (src/events/event.ts) and
//   the scroll wrap (gates.ts) consumes them, so wheelIntents has a
//   producer through dispatch here; the canvas backend still forwards
//   no wheel. One-finger drag scrolling and the scrollbar drags (wired
//   through the start-scroll intent that app.toplevel handles) remain
//   integration work.

import { bounds, type Elem, type Vec2 } from "../../views/model.ts";
import type { Path } from "../../effects/paths.ts";
import {
  defineComponent,
  type Component,
  type Props,
} from "../../model/component.ts";
import { gated } from "./gates.ts";
import { clampScalar, scrollMax } from "./geometry.ts";
import { horizontalScrollbar, verticalScrollbar } from "./scrollbar.ts";

// Momentum: a flick continues with decaying velocity and stops at the
// range ends; disabled under reduced motion (momentum, advisory). The
// frames are the offsets of successive animation ticks; the velocity
// decays geometrically and an axis stops when its velocity dies out or
// its offset is pinned at a range end by the clamped step.
export const MOMENTUM_DECAY = 0.95;
const MOMENTUM_EPSILON = 0.1;
const MOMENTUM_MAX_FRAMES = 600;

export function momentumFrames(
  start: Vec2,
  velocity: Vec2,
  total: Vec2,
  viewport: Vec2,
  reducedMotion: boolean,
): readonly Vec2[] {
  if (reducedMotion) return [];
  const max = scrollMax(total, viewport);
  let o = start;
  let v = velocity;
  const frames: Vec2[] = [];
  for (let i = 0; i < MOMENTUM_MAX_FRAMES; i++) {
    if (!axisMoving(o, v, max, 0) && !axisMoving(o, v, max, 1)) break;
    o = [
      clampScalar(o[0] + v[0], max[0]),
      clampScalar(o[1] + v[1], max[1]),
    ];
    frames.push(o);
    v = [v[0] * MOMENTUM_DECAY, v[1] * MOMENTUM_DECAY];
  }
  return frames;
}

// An axis is still moving while its velocity lives and its clamped step
// would actually move the offset; a velocity pushing outward from a
// range end is already stopped there ("stops at the range ends").
function axisMoving(o: Vec2, v: Vec2, max: Vec2, axis: 0 | 1): boolean {
  const vel = v[axis];
  if (Math.abs(vel) < MOMENTUM_EPSILON) return false;
  return clampScalar(o[axis] + vel, max[axis]) !== o[axis];
}

// The scrollview's view: the body translated by the negated offset
// under the clip gates, plus the conditional scrollbars. The stored
// offset is used as-is (stale_offset_snaps: no clamp at render).
export function scrollviewView(props: Props): readonly Elem[] {
  const offset = (props["offset"] as Vec2 | undefined) ?? [0, 0];
  const viewport = props["scroll-bounds"] as Vec2;
  const body = props["body"] as Elem;
  const $offset = props["$offset"] as Path;
  const total = bounds(body);

  const content = gated({ viewport, offset, total, $offset }, body);
  const bars: Elem[] = [];
  if (total[1] > viewport[1]) {
    bars.push(verticalScrollbar({ offset, total, viewport, $offset }));
  }
  if (total[0] > viewport[0]) {
    bars.push(horizontalScrollbar({ offset, total, viewport, $offset }));
  }
  return [content, ...bars];
}

// The scrollview component: offset defaults to [0, 0] (default_offset).
export const scrollview: Component = defineComponent(
  "scrollview",
  [{ keys: ["offset", "scroll-bounds", "body"], defaults: { offset: [0, 0] } }],
  (props) => scrollviewView(props),
);
