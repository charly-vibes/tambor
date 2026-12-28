/**
 * Purpose: the runtime-backed requestDraw repaint contract (tambor-ln43).
 * Responsibilities: a canvas backend hosting an app runtime paints the
 *   runtime's current render — in the headless immediate path and in the
 *   raf-scheduled path — when an input event changes the tree, keeping
 *   one draw per event (raf_coalesced).
 * Rationale: openspec/specs/backend-render/spec.md is the design authority;
 *   resize's drawView and attach's view thunk already consult the runtime,
 *   so a flush must not repaint the stale last-drawn tree while input-derived
 *   state has already moved past it.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { CanvasBackend } from "../src/render/canvas.ts";
import { createCanvas, type SimCanvas } from "../src/render/domsim.ts";
import { on, rectangle, type Elem } from "../src/views/model.ts";

/** The toggle state: every routed click widens the rectangle. */
interface Clicks {
  readonly clicks: number;
}

/** The view under test: the rectangle widens with the click count. */
function bumpView(state: unknown): Elem {
  const clicks = (state as Clicks).clicks;
  return on("mouse-down", () => [["bump"]], rectangle(10 + clicks * 10, 10));
}

/** One routed click bumps the count by one; other intents leave it. */
function bumpHandler(state: unknown, intents: readonly unknown[]): Clicks {
  const bumped = intents.some(
    (intent) => (intent as readonly unknown[])[0] === "bump",
  );
  return { clicks: (state as Clicks).clicks + (bumped ? 1 : 0) };
}

/** A runtime-backed backend attached to a sim canvas at dpr 1. */
function mounted(): { backend: CanvasBackend; surface: SimCanvas } {
  const backend = new CanvasBackend({
    state: { clicks: 0 } satisfies Clicks,
    view: bumpView,
    handler: bumpHandler,
  });
  const surface = createCanvas();
  backend.attach(surface);
  return { backend, surface };
}

/** One routed pointerdown at a point inside the rectangle. */
function clickDown(surface: SimCanvas): void {
  surface.dispatch({ type: "pointerdown", clientX: 5, clientY: 5 });
}

/** A fake frame pump: rAF callbacks queue instead of scheduling. */
function stubFrames(): (() => void)[] {
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void): number => {
    frames.push(cb);
    return frames.length;
  });
  return frames;
}

/** Run the queued frame callbacks and empty the queue. */
function pump(frames: (() => void)[]): void {
  frames.splice(0).forEach((cb) => cb());
}

describe("requestDraw paints the runtime's tree (tambor-ln43)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("the headless path paints the runtime's render, not the stale last", () => {
    const backend = new CanvasBackend({
      state: { clicks: 0 } satisfies Clicks,
      view: bumpView,
      handler: bumpHandler,
    });
    backend.requestDraw();
    expect(backend.drawCount).toBe(1);
    expect(backend.image.inkBounds()).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it("a pointerdown repaints the runtime's changed tree headless", () => {
    const { backend, surface } = mounted();
    clickDown(surface);
    expect(backend.runtime?.state).toEqual({ clicks: 1 });
    expect(backend.drawCount).toBe(1);
    expect(backend.image.inkBounds()).toEqual({ x: 0, y: 0, width: 20, height: 10 });
  });

  it("the raf path paints the runtime's changed tree on the flush", () => {
    const frames = stubFrames();
    const { backend, surface } = mounted();
    clickDown(surface);
    expect(backend.drawCount).toBe(0);
    pump(frames);
    expect(backend.drawCount).toBe(1);
    expect(backend.image.inkBounds()).toEqual({ x: 0, y: 0, width: 20, height: 10 });
  });

  it("a burst coalesces to one draw whose flush is the current tree", () => {
    const frames = stubFrames();
    const { backend, surface } = mounted();
    clickDown(surface);
    clickDown(surface);
    pump(frames);
    expect(backend.drawCount).toBe(1);
    expect(backend.image.inkBounds()).toEqual({ x: 0, y: 0, width: 30, height: 10 });
  });
});
