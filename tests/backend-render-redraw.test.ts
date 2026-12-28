/**
 * Purpose: the cost of one raw pointer event at a mounted backend.
 * Responsibilities: one redraw per raw event, however many events it
 *   forwards, and no view derivation spent on the global-move capability
 *   check while the just-routed tree is still current, on the canvas and
 *   the dom backend.
 * Rationale: openspec/specs/event-model capability_queries gates the global
 *   move on the tree it will be routed against, so the check may reuse a
 *   tree only until a handler batch has run.
 */

import { describe, expect, it } from "vitest";

import type { RuntimeOptions } from "../src/render/backend.ts";
import { CanvasBackend } from "../src/render/canvas.ts";
import { DomBackend } from "../src/render/dom.ts";
import { SimElement, createCanvas } from "../src/render/domsim.ts";
import { on, rectangle, type Elem } from "../src/views/model.ts";

const listening = (): Elem => on("mouse-move-global", () => [], rectangle(10, 10));
const deaf = (): Elem => rectangle(10, 10);

const MOUNTS = {
  canvas: (options: RuntimeOptions) => {
    const backend = new CanvasBackend(options);
    const surface = createCanvas();
    backend.attach(surface);
    return { backend, surface };
  },
  dom: (options: RuntimeOptions) => {
    const backend = new DomBackend(options);
    const surface = new SimElement("div");
    backend.attach(surface);
    return { backend, surface };
  },
};

/** draws and derivations one pointermove costs */
function moveCost(name: keyof typeof MOUNTS, view: () => Elem) {
  let derived = 0;
  const { backend, surface } = MOUNTS[name]({
    view: () => {
      derived++;
      return view();
    },
  });
  surface.dispatch({ type: "pointermove", clientX: 3, clientY: 4 });
  return { draws: backend.drawCount, derived };
}

describe("one raw pointermove", () => {
  /** canvas: route, then the global move's route. dom also derives its redraw */
  it.each([
    ["canvas", "listening", listening, 3],
    ["canvas", "deaf", deaf, 2],
    ["dom", "listening", listening, 3],
    ["dom", "deaf", deaf, 2],
  ] as const)("costs one draw on %s with a %s view", (name, _kind, view, derived) => {
    expect(moveCost(name, view)).toEqual({ draws: 1, derived });
    /** one extra derivation: requestDraw paints the runtime's current tree (tambor-ln43 freshness), on top of the route's capability-check derivation */
  });

  it.each(["canvas", "dom"] as const)("asks the %s capability check of the post-move tree", (name) => {
    const { backend, surface } = MOUNTS[name]({
      state: { armed: false, globals: 0 },
      view: (state) => {
        const move = on("mouse-move", () => [["arm"]], rectangle(10, 10));
        return (state as { armed: boolean }).armed
          ? on("mouse-move-global", () => [["global"]], move)
          : move;
      },
      handler: (state, intents) => {
        const s = state as { armed: boolean; globals: number };
        const types = intents.map((intent) => (intent as readonly unknown[])[0]);
        return {
          armed: s.armed || types.includes("arm"),
          globals: s.globals + (types.includes("global") ? 1 : 0),
        };
      },
    });

    surface.dispatch({ type: "pointermove", clientX: 3, clientY: 4 });

    expect(backend.runtime?.state).toEqual({ armed: true, globals: 1 });
  });
});
