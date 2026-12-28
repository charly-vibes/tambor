/**
 * Purpose: regression coverage for the closed view protocol of the event
 *   router (close-view-protocol).
 * Responsibilities: delivery through the keyed, scale, rotate and scissor
 *   wrappers (flat and behind the group index), the capability queries
 *   through them, the unknown-tag behaviour per profile, and the type pin
 *   on the wire table.
 * Rationale: openspec/specs/event-model/spec.md — keyed_transparent,
 *   coords_translated, scissor_clips_pointer, router_exhaustive. Each
 *   wrapper returns the intents of the bare node when hit.
 */

import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { makeHeadlessApp } from "../src/app/app.ts";
import { makeTopApp } from "../src/app/top.ts";
import { onBubble } from "../src/events/bubble.ts";
import {
  dispatch,
  hasKeyEvent,
  hasKeyPress,
  hasMouseMoveGlobal,
  type LeafTag,
  type WireTable,
  type WrapperTag,
} from "../src/events/dispatch.ts";
import { keyPress, mouseDown, mouseMoveGlobal, type TamborEvent } from "../src/events/event.ts";
import {
  button,
  keyed,
  on,
  rectangle,
  translate,
  type Elem,
  type IntentList,
  type Node,
} from "../src/views/model.ts";
import { rotate, scale, scissor } from "../src/views/transforms.ts";

const QUARTER = Math.PI / 2;
const clicked = (): Elem => button("ok", () => [["clicked"]]);
const spot = (): Elem =>
  on("mouse-down", (pos: unknown) => [["at", ...(pos as number[])]], rectangle(40, 30));
const foreign = { type: "mystery", drawables: [clicked()] } as unknown as Elem;

/** The single ["at", x, y] intent of a spot hit at pos, rounded. */
function hitAt(view: Elem, event: TamborEvent): readonly number[] | null {
  const [intent] = dispatch(view, event);
  return intent === undefined ? null : intent.slice(1).map((n) => Math.round(n as number));
}

describe("p_keyed_transparent: keyed delivers as its inner node does", () => {
  it("a handler under keyed fires, nested groups included", () => {
    const bare = dispatch(clicked(), mouseDown([5, 5]));

    expect(bare).toEqual([["clicked"]]);
    expect(dispatch(keyed(1, clicked()), mouseDown([5, 5]))).toEqual(bare);
    expect(
      dispatch(keyed("a", translate(0, 0, [keyed("b", clicked())])), mouseDown([5, 5])),
    ).toEqual(bare);
    expect(dispatch(keyed(1, clicked()), mouseDown([500, 5]))).toEqual([]);
  });
});

describe("p_inverse_map: scale and rotate hand handlers their own frame", () => {
  it("a scaled frame receives the local position", () => {
    const view = scale(2, 3, spot());

    expect(hitAt(view, mouseDown([60, 60]))).toEqual([30, 20]);
    expect(hitAt(view, mouseDown([80, 60]))).toBeNull();
    expect(hitAt(view, mouseDown([60, 90]))).toBeNull();
    expect(dispatch(scale(2, 2, clicked()), mouseDown([80, 80]))).toEqual([["clicked"]]);
  });

  it("a rotated frame receives the local position", () => {
    const view = rotate(QUARTER, spot());

    expect(hitAt(view, mouseDown([-10, 20]))).toEqual([20, 10]);
    expect(hitAt(view, mouseDown([10, 20]))).toBeNull();
    expect(dispatch(translate(44, 0, rotate(QUARTER, clicked())), mouseDown([30, 5]))).toEqual([
      ["clicked"],
    ]);
  });

  it("maps global moves too", () => {
    const view = scale(2, 2, on("mouse-move-global", (pos: unknown) => [["at", pos]]));

    expect(dispatch(view, mouseMoveGlobal([10, 8]))).toEqual([["at", [5, 4]]]);
  });

  it.each([
    ["rotate", rotate(QUARTER, spot()), [-10, 20]],
    ["mirrored scale", scale(-1, 1, spot()), [-20, 10]],
  ] as const)("reaches a %s child of an indexed group", (_name, wrapper, pos) => {
    const siblings: Elem[] = [wrapper];
    while (siblings.length < 70) siblings.push(translate(200, 200, rectangle(1, 1)));

    expect(dispatch(siblings, mouseDown(pos))).toEqual(dispatch(wrapper, mouseDown(pos)));
    expect(dispatch(siblings, mouseDown(pos))).toHaveLength(1);
  });
});

describe("p_scissor_clip: scissor clips pointer events only", () => {
  const clip = scissor(0, 0, 20, 20, clicked());

  it("a press outside the clip is inert, half-open", () => {
    expect(dispatch(clip, mouseDown([19, 19]))).toEqual([["clicked"]]);
    expect(dispatch(clip, mouseDown([20, 5]))).toEqual([]);
    expect(dispatch(clip, mouseDown([5, 20]))).toEqual([]);
    expect(dispatch(scissor(10, 10, 20, 20, clicked()), mouseDown([9, 15]))).toEqual([]);
  });

  it("clips in the frame the wrapper sits in", () => {
    expect(dispatch(scale(2, 2, clip), mouseDown([38, 38]))).toEqual([["clicked"]]);
    expect(dispatch(scale(2, 2, clip), mouseDown([42, 5]))).toEqual([]);
  });

  it("keyboard passes the clip, and global events too", () => {
    const view = scissor(
      0,
      0,
      20,
      20,
      on("key-press", () => [["key"]]),
      on("mouse-move-global", () => [["move"]]),
    );

    expect(dispatch(view, keyPress("a"))).toEqual([["key"]]);
    expect(dispatch(view, mouseMoveGlobal([500, 500]))).toEqual([["move"]]);
  });
});

describe("capability queries see through the wrappers", () => {
  const handlers = [
    on("key-press", () => []),
    on("key-event", () => []),
    on("mouse-move-global", () => []),
  ];

  it.each<[string, Elem]>([
    ["keyed", keyed(1, on("key-press", () => [], ...handlers))],
    ["scale", scale(2, 2, ...handlers)],
    ["rotate", rotate(1, ...handlers)],
    ["scissor", scissor(0, 0, 1, 1, ...handlers)],
  ])("under %s", (_name, view) => {
    expect([hasKeyPress(view), hasKeyEvent(view), hasMouseMoveGlobal(view)]).toEqual([
      true,
      true,
      true,
    ]);
  });
});

describe("p_router_unknown: a tag outside the union", () => {
  it("an unknown host tag throws under strict, naming it", () => {
    expect(() => dispatch(foreign, mouseDown([5, 5]))).toThrow("unknown node type: mystery");
    expect(() => dispatch(keyed(1, foreign), mouseDown([5, 5]), "strict")).toThrow("mystery");
  });

  it("is logged and skipped under membrane, siblings still delivered", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const view: Elem = [clicked(), foreign];

    expect(dispatch(view, mouseDown([5, 5]), "membrane")).toEqual([["clicked"]]);
    expect(dispatch(onBubble((i: IntentList) => i, foreign), keyPress("a"), "membrane")).toEqual(
      [],
    );
    expect(log).toHaveBeenCalledWith("unknown node type skipped: mystery");
    log.mockRestore();
  });

  it("gates over an unknown node and follows the app's profile through send", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const view = (): Elem => on("mouse-up", () => [], rectangle(10, 10), foreign);

    for (const make of [makeHeadlessApp, makeTopApp]) {
      const membrane = make({ view, state: {}, profile: "membrane" });
      expect(() => membrane.send(mouseDown([1, 1]))).not.toThrow();
      expect(() => make({ view, state: {} }).send(mouseDown([1, 1]))).toThrow(
        "unknown node type: mystery",
      );
    }
    log.mockRestore();
  });
});

describe("the wire table covers the union", () => {
  it("a missing wire fails to compile", () => {
    expectTypeOf<WrapperTag | LeafTag>().toEqualTypeOf<Node["type"]>();
    expectTypeOf<WrapperTag & LeafTag>().toEqualTypeOf<never>();
    // @ts-expect-error a table without the keyed wire is not the router's table
    const missing: WireTable = {} as Omit<WireTable, "keyed">;
    expect(missing).toEqual({});
  });
});
