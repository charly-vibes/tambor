// @vitest-environment jsdom
// Purpose: the pointer wire of the backends, driven by DOM pointer
//   events: global moves and pointerType reach the components.
// Responsibilities: a mounted slider tracks a drag before release and
//   stops after a release off the track, a mounted hover button's flag
//   follows the pointer in and out of the button and the surface, a touch pointer never starts hover, and the
//   canvas backend delivers the same global moves only when the view
//   listens for them.
// Rationale: openspec/specs/event-model (global_move_all,
//   capability_queries) and openspec/specs/components-hover
//   (hover_leave, touch_no_hover) are the design authority. The events
//   enter at the surface, never through mouseMoveGlobal(), so a backend
//   that drops the global move or the device type fails here.

import { describe, expect, it } from "vitest";

import { button, hoverRefs } from "../src/components/hover/hover.ts";
import { slider, sliderRefs } from "../src/components/numeric/slider.ts";
import { makeApp, type App } from "../src/effects/dispatch.ts";
import { select, type Path } from "../src/effects/paths.ts";
import { wrapOn } from "../src/events/bubble.ts";
import type { IntentList } from "../src/views/model.ts";
import { call, render } from "../src/model/component.ts";
import { CanvasBackend } from "../src/render/canvas.ts";
import { createCanvas } from "../src/render/domsim.ts";
import { on, rectangle, type Elem } from "../src/views/model.ts";
import { mounted, stubFrames, unstubFrames } from "./helpers/runtime-invalidation-rig.ts";

const NUM: Path = [["keypath", "num"]];
const MDOWN: Path = [["keypath", "mdown"]];
const EXTRA: Path = [["keypath", "::extra"]];

// A 100 px track over 0..100, so the local x is the value.
function sliderView(state: unknown): Elem {
  const s = state as typeof sliderState;
  return render(
    call(slider, {
      num: s.num,
      min: 0,
      max: 100,
      "mdown?": s.mdown,
      $num: NUM,
      "$mdown?": MDOWN,
    }),
  ) as Elem;
}

const sliderState = { num: 0, mdown: false };

function buttonView(state: unknown): Elem {
  /** the app state is the button's scratch root */
  const root = state as Record<string, Record<string, unknown> | undefined>;
  return render(button("go", undefined, { extra: root["::extra"] ?? {}, $extra: EXTRA })) as Elem;
}

// The button under a wrap-on root, the shape the todo demo mounts.
function wrappedButtonApp(): App {
  return makeApp({
    view: (state) =>
      wrapOn(
        [["key-press", (inner, ...args) => (inner as (...a: unknown[]) => IntentList)(...args)]],
        buttonView(state),
      ) as unknown as Elem,
    state: {},
    refs: hoverRefs,
  });
}

/** The button's hover? flag, addressed the way the wrapper derives it. */
const HOVER = button("go", undefined, {}).props["$hover?"] as Path;

interface PointerInit {
  readonly at: readonly [number, number];
  readonly buttons?: number;
  readonly pointerType?: "mouse" | "touch";
}

// One DOM pointer event on the surface host. jsdom has no layout, so the
// surface sits at the client origin.
function fire(
  target: { dispatchEvent(ev: unknown): unknown },
  type: string,
  { at, buttons = 0, pointerType = "mouse" }: PointerInit,
): void {
  // the jsdom constructor, typed here: the tsconfig has no DOM lib
  const host = globalThis as unknown as {
    MouseEvent: new (type: string, init: object) => object;
  };
  const ev = new host.MouseEvent(type, { clientX: at[0], clientY: at[1], buttons });
  Object.defineProperty(ev, "pointerType", { value: pointerType });
  target.dispatchEvent(ev);
}

describe("mounted app: DOM pointer events", () => {
  it("a slider drag changes the value before release", () => {
    const app = makeApp({ view: sliderView, state: sliderState, refs: sliderRefs });
    const { spa } = mounted(app);
    const surface = spa.surface.host;

    fire(surface, "pointerdown", { at: [30, 5], buttons: 1 });
    fire(surface, "pointermove", { at: [80, 5], buttons: 1 });

    expect(app.getState()).toMatchObject({ num: 80 });
    spa.unmount();
  });

  it("a slider released off the track ignores later hovering", () => {
    const frames = stubFrames();
    try {
      const app = makeApp({ view: sliderView, state: sliderState, refs: sliderRefs });
      const { spa } = mounted(app);
      const surface = spa.surface.host;

      fire(surface, "pointerdown", { at: [30, 5], buttons: 1 });
      // the pressed frame is on screen before the pointer goes anywhere
      for (const frame of frames.splice(0)) frame();
      fire(surface, "pointerup", { at: [200, 200] });
      fire(surface, "pointermove", { at: [80, 5] });

      expect(app.getState()).toMatchObject({ num: 30, mdown: false });
      spa.unmount();
    } finally {
      unstubFrames();
    }
  });

  it("a hover button's flag is true inside and false outside", () => {
    const app = wrappedButtonApp();
    const { spa } = mounted(app);
    const surface = spa.surface.host;
    const hovered = (): unknown => select(app.getState(), HOVER);

    fire(surface, "pointermove", { at: [10, 10] });
    expect(hovered()).toBe(true);
    fire(surface, "pointermove", { at: [200, 200] });
    expect(hovered()).toBe(false);

    // leaving the surface from inside the button, with no further move
    fire(surface, "pointermove", { at: [10, 10] });
    expect(hovered()).toBe(true);
    fire(surface, "pointerleave", { at: [0, 10] });
    expect(hovered()).toBe(false);
    spa.unmount();
  });

  it("a touch pointer never starts hover", () => {
    const app = wrappedButtonApp();
    const { spa } = mounted(app);
    const surface = spa.surface.host;
    const at = [10, 10] as const;
    const flags: unknown[] = [];
    app.subscribe?.(() => flags.push(select(app.getState(), HOVER)));

    fire(surface, "pointerdown", { at, buttons: 1, pointerType: "touch" });
    fire(surface, "pointermove", { at, buttons: 1, pointerType: "touch" });
    fire(surface, "pointerup", { at, pointerType: "touch" });
    fire(surface, "pointerleave", { at, pointerType: "touch" });

    expect(flags).not.toContain(true);
    // the same spot does start hover for a mouse
    fire(surface, "pointermove", { at });
    expect(select(app.getState(), HOVER)).toBe(true);
    spa.unmount();
  });
});

describe("canvas backend: global moves", () => {
  it("a slider drag changes the value before release", () => {
    const backend = new CanvasBackend({
      containerSize: [200, 100],
      view: sliderView,
      state: sliderState,
      refs: sliderRefs,
    });
    const surface = createCanvas();
    backend.attach(surface);

    surface.dispatch({ type: "pointerdown", clientX: 30, clientY: 5, buttons: 1 });
    surface.dispatch({ type: "pointermove", clientX: 80, clientY: 5, buttons: 1 });

    expect(backend.runtime?.state).toMatchObject({ num: 80 });
  });

  it("follows a move with a global move, and leaving with an outside one, only when something listens", () => {
    const seen = (view: Elem): readonly (readonly [string, boolean])[] => {
      const backend = new CanvasBackend({ containerSize: [200, 100] });
      const surface = createCanvas();
      backend.attach(surface);
      backend.draw(view);
      const events: (readonly [string, boolean])[] = [];
      backend.subscribe((ev) =>
        events.push([ev.type, (ev.pos?.[0] ?? 0) < 0 && (ev.pos?.[1] ?? 0) < 0]),
      );
      surface.dispatch({ type: "pointermove", clientX: 3, clientY: 4 });
      surface.dispatch({ type: "pointerleave", clientX: 0, clientY: 4 });
      return events;
    };

    expect(seen(on("mouse-move-global", () => [], rectangle(10, 10)))).toEqual([
      ["mouse-move", false],
      ["mouse-move-global", false],
      ["mouse-move-global", true],
    ]);
    expect(seen(rectangle(10, 10))).toEqual([["mouse-move", false]]);
  });
});
