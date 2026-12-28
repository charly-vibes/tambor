// Purpose: the number-slider component of components.numeric — the
//   draggable track that maps the x position onto [min, max].
// Responsibilities: the slider declares num, min, max, integer?, mdown?
//   and max-width (defaulting to 100, slider_max_width_default); the
//   value is min + (x / maxWidth) * (max - min), truncated toward zero
//   when integer? is true, then clamped to [min, max]
//   (slider_mapping); the track is the full max-width and the filled
//   width is maxWidth * (num - min) / (max - min) (slider_fill); the
//   label shows num itself when integer? and num with two decimals
//   otherwise (slider_label); pointer down sets mdown? true and
//   updates, pointer move updates only while mdown? is true, and
//   pointer up sets mdown? false and updates, and a move with the
//   button released sets mdown? false only (slider_gesture); on
//   touch the slider keeps receiving moves after the finger leaves its
//   bounds until release (slider_pointer_capture). The handlers are the
//   slider/slide and slider/move refs of sliderRefs.
// Rationale: openspec/specs/components-numeric/spec.md is the design authority —
//   never improvise semantics beyond its constraint rows. The move
//   handler listens on mouse-move-global and is rendered only while
//   mdown? is true: the render-time read of the gesture state gates
//   the moves (slider_gesture, with the repaint loop re-arming it once
//   the down effect lands), and the global kind is delivered regardless
//   of bounds, which is exactly the touch capture the advisory row
//   names (slider_pointer_capture). The corpus does not name a track
//   height; the constant here is presentation-only and no contract
//   reads it.

import type { IntentList } from "../../events/bubble.ts";
import { onPairs } from "../../events/bubble.ts";
import type { TamborEvent } from "../../events/event.ts";
import { defineComponent, type Props } from "../../model/component.ts";
import type { Path } from "../../effects/paths.ts";
import { verticalLayout } from "../../views/layout.ts";
import { defref, type RefMap } from "../../refs.ts";
import {
  label as labelNode,
  rectangle,
  type Handler,
  type Vec2,
} from "../../views/model.ts";

// The default mapping width (slider_max_width_default).
export const DEFAULT_MAX_WIDTH = 100;

// Track height — presentation-only, the corpus does not name it.
export const TRACK_HEIGHT = 10;

// The mapping (slider_mapping): min + (x / maxWidth) * (max - min),
// truncated toward zero when integer? is true, then clamped to
// [min, max].
export function mapValue(
  x: number,
  min: number,
  max: number,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  integer = false,
): number {
  const raw = min + (x / maxWidth) * (max - min);
  const truncated = integer ? Math.trunc(raw) : raw;
  return Math.min(max, Math.max(min, truncated));
}

// The label (slider_label): num itself when integer?, num with two
// decimals otherwise.
export function sliderLabel(num: number, integer: boolean): string {
  return integer ? String(num) : num.toFixed(2);
}

// The filled width (slider_fill): maxWidth * (num - min) / (max - min).
export function fillWidth(
  num: number,
  min: number,
  max: number,
  maxWidth: number = DEFAULT_MAX_WIDTH,
): number {
  return (maxWidth * (num - min)) / (max - min);
}

/** What the gesture handlers close over. */
interface Track {
  readonly $num: Path;
  readonly $mdown: Path;
  readonly min: number;
  readonly max: number;
  readonly maxWidth: number;
  readonly integer: boolean;
}

/** The write of the value under the pointer. */
function valueAt(d: Track, pos: Vec2) {
  return ["set", d.$num, mapValue(pos[0], d.min, d.max, d.maxWidth, d.integer)] as const;
}

/** Pointer down and up: update, and set mdown? to the new gesture state. */
const slide = defref(
  "slider/slide",
  (d: Track & { readonly mdown: boolean }) =>
    (pos: Vec2): IntentList => [valueAt(d, pos), ["set", d.$mdown, d.mdown]],
);

/** Pointer move updates only while the button is down (slider_gesture). */
const move = defref(
  "slider/move",
  (d: Track) =>
    (pos: Vec2, event: TamborEvent): IntentList =>
      event.down === false ? [["set", d.$mdown, false]] : [valueAt(d, pos)],
);

export const sliderRefs: RefMap = { ...slide.refs, ...move.refs };

// The gesture handlers (slider_gesture). Pointer handlers receive the
// node-local position; the global move handler also receives the event.
// The move handler exists only in the pressed render, and being global it
// keeps arriving after the finger leaves the bounds until release
// (slider_pointer_capture). mouse-up is bounds-gated, so a release off
// the track is first seen as a move with the button up: it disarms
// without updating.
function gesturePairs(mdown: boolean, track: Track): readonly (readonly [string, Handler])[] {
  const down = ["mouse-down", slide({ ...track, mdown: true })] as const;
  const up = ["mouse-up", slide({ ...track, mdown: false })] as const;
  return mdown ? [down, ["mouse-move-global", move(track)], up] : [down, up];
}

// The number-slider: a track with its fill and the value's label; the
// gesture handlers update num and track mdown? in the call-site
// scratch (slider_gesture).
export const slider = defineComponent(
  "number-slider",
  [
    {
      keys: ["num", "min", "max", "integer?", "mdown?", "max-width"],
      defaults: { "max-width": DEFAULT_MAX_WIDTH },
    },
  ],
  (props: Props) => {
    const num = props["num"] as number;
    const min = props["min"] as number;
    const max = props["max"] as number;
    const integer = props["integer?"] === true;
    const mdown = props["mdown?"] === true;
    const maxWidth = props["max-width"] as number;
    const $num = props["$num"] as Path;
    const $mdown = props["$mdown?"] as Path;

    const pairs = gesturePairs(mdown, { $num, $mdown, min, max, maxWidth, integer });

    // the track is the full max-width; the fill is the filled width
    // (slider_fill) drawn over it
    const track = rectangle(maxWidth, TRACK_HEIGHT);
    const fill = rectangle(fillWidth(num, min, max, maxWidth), TRACK_HEIGHT);

    return verticalLayout([
      onPairs(pairs, [track, fill]),
      labelNode(sliderLabel(num, integer)),
    ]);
  },
);
