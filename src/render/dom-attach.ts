// Purpose: the dom and canvas backends' raw-event wiring — what attach(surface)
//   listens for and how one raw DOM event becomes routed corpus events.
// Responsibilities: register the surface listeners, normalise each raw
//   event, add the global mouse move where the drawn tree asks for one,
//   convert real px back to unit space at cellScale > 1, and request one
//   redraw per raw event.
// Rationale: split out of dom.ts (file cap). The backend owns routing and
//   drawing, so both arrive as a SurfaceSink; input normalisation stays the
//   shared normalizeDOMEvent/globalMove of input.ts (input_forwarded).

import type { Vec2 } from "../views/model.ts";
import type { TamborEvent } from "../events/event.ts";
import type { ElementLike, SimEvent } from "./domsim.ts";
import { globalMove, normalizeDOMEvent } from "./input.ts";
import type { AnyDraw } from "../views/transforms.ts";

// What the wiring needs from its backend.
export interface SurfaceSink {
  readonly cellScale: number;
  // the tree a global move is routed against
  readonly view: () => AnyDraw;
  /** subscribers and runtime see the event, with no redraw; returns the
   * routed tree while it is still current */
  readonly route: (event: TamborEvent) => AnyDraw | undefined;
  readonly redraw: () => void;
}

// Pointer positions arrive in real px (the scaled surface's rect is
// bounds×k) and routing is in unit space — divide the coordinates back;
// wheel deltas are also device px per tick, so they divide too. Events
// without coordinates (keyboard, clipboard) pass through untouched.
function unscaleEvent(ev: TamborEvent, k: number): TamborEvent {
  if (ev.pos === undefined && ev.delta === undefined) return ev;
  return {
    ...ev,
    ...(ev.pos !== undefined ? { pos: [ev.pos[0] / k, ev.pos[1] / k] } : {}),
    ...(ev.delta !== undefined
      ? { delta: [ev.delta[0] / k, ev.delta[1] / k] }
      : {}),
  };
}

export function wireDomSurface(
  surface: Pick<ElementLike, "getBoundingClientRect" | "addEventListener">,
  sink: SurfaceSink,
): void {
  const origin = (): Vec2 => {
    const r = surface.getBoundingClientRect();
    return [r.x, r.y];
  };
  const send = (ev: TamborEvent): AnyDraw | undefined =>
    sink.route(sink.cellScale === 1 ? ev : unscaleEvent(ev, sink.cellScale));
  const forward = (raw: SimEvent): void => {
    const at = origin();
    const ev = normalizeDOMEvent(raw, at);
    const routed = ev ? send(ev) : undefined;
    /** asked after the move is routed, so it sees the move's effects */
    const global = globalMove(raw, at, routed === undefined ? sink.view : () => routed);
    if (global) send(global);
    // one redraw per raw event, however many events it forwarded
    if (ev || global) sink.redraw();
  };
  surface.addEventListener("pointerdown", forward);
  surface.addEventListener("pointermove", forward);
  surface.addEventListener("pointerup", forward);
  surface.addEventListener("pointerleave", forward);
  surface.addEventListener("keydown", forward);
  surface.addEventListener("paste", forward);
}
