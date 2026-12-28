/**
 * Purpose: touch routing through the transform, clip and keyed wrappers
 *   and under each profile (close-view-protocol).
 * Responsibilities: slopDispatch delivers under keyed, scale, rotate and
 *   scissor what the router delivers, pads targets in screen space, and
 *   treats a tag outside the union as the router does.
 * Rationale: openspec/specs/event-model/spec.md coords_translated,
 *   scissor_clips_pointer and router_exhaustive hold for touch input too;
 *   openspec/specs/ui-mobile/spec.md hit_slop pads what is on screen.
 */

import { describe, expect, it, vi } from "vitest";

import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown, type TamborEvent } from "../src/events/event.ts";
import { slopDispatch } from "../src/ui/slop.ts";
import { keyed, on, rectangle, translate, type Elem, type Vec2 } from "../src/views/model.ts";
import { rotate, scale, scissor } from "../src/views/transforms.ts";

const touch = (pos: Vec2): TamborEvent => mouseDown(pos, { pointerType: "touch" });
const spot = (w = 40, h = 30): Elem =>
  on("mouse-down", (pos: unknown) => [["at", ...(pos as number[]).map(Math.round)]], rectangle(w, h));

describe("touch routing through the wrappers", () => {
  it.each<[string, Elem, Vec2, Vec2]>([
    ["keyed", keyed(1, spot()), [30, 20], [30, 20]],
    ["scale", scale(2, 2, spot()), [60, 40], [30, 20]],
    ["rotate", translate(100, 0, rotate(Math.PI / 2, spot())), [90, 20], [20, 10]],
    ["scissor", scissor(0, 0, 100, 100, spot()), [30, 20], [30, 20]],
  ])("delivers under %s what the router delivers", (_name, view, pos, local) => {
    expect(slopDispatch(view, touch(pos))).toEqual([["at", ...local]]);
    expect(slopDispatch(view, touch(pos))).toEqual(dispatch(view, mouseDown(pos)));
  });

  it("pads the target as it appears on screen", () => {
    // 40 by 30 drawn at half size: 20 by 15 around (10, 7.5)
    const view = scale(0.5, 0.5, spot());

    expect(slopDispatch(view, touch([30, 7]))).toEqual([["at", 60, 14]]);
    expect(slopDispatch(view, touch([34, 7]))).toEqual([]);
    expect(slopDispatch(scale(0, 0, spot()), touch([0, 0]))).toEqual([]);
  });

  it("is clipped by scissor, slop padding and hidden targets included", () => {
    expect(slopDispatch(scissor(0, 0, 20, 20, spot()), touch([30, 10]))).toEqual([]);
    // the target lies wholly outside the clip, its padding reaches inside
    const hidden = scissor(0, 0, 100, 100, translate(105, 10, spot(10, 10)));
    expect(slopDispatch(hidden, touch([95, 15]))).toEqual([]);
  });

  it("forwards a mismatched kind to the children in the target's frame", () => {
    const view = translate(100, 0, on("mouse-up", () => [], spot()));

    expect(slopDispatch(view, touch([130, 20]))).toEqual([["at", 30, 20]]);
  });

  it("treats a tag outside the union as the router does", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const view: Elem = [spot(), { type: "mystery", drawables: [spot()] } as unknown as Elem];

    for (const event of [touch([30, 20]), mouseDown([30, 20])]) {
      expect(() => slopDispatch(view, event)).toThrow("unknown node type: mystery");
      expect(slopDispatch(view, event, "membrane")).toEqual([["at", 30, 20]]);
    }
    expect(log).toHaveBeenCalledWith("unknown node type skipped: mystery");
    log.mockRestore();
  });
});
