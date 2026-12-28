// Purpose: regression coverage for routing over the backend-side image
//   and scissor nodes (tambor-df2m).
// Responsibilities: pointer delivery through a handler wrapping an
//   image and across sibling groups containing a scissor, on both
//   sides of the spatial-index threshold; unlisted node types are sized
//   from their drawables.
// Rationale: openspec/specs/event-model/spec.md routes by node bounds,
//   so every node a view may hold needs geometry; an unknown type is
//   sized like the draw fallback (backend-render primitive_set) and the
//   router, not geometry, rejects it.

import { describe, expect, it } from "vitest";

import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { image, scissor } from "../src/views/transforms.ts";
import { bounds, on, rectangle, type Elem } from "../src/views/model.ts";

const hit = () => on("mouse-down", () => [["hit"]], image(10, 10));

describe("routing over image and scissor nodes", () => {
  it("delivers a mouse-down inside a wrapped image's box only", () => {
    expect(dispatch(hit(), mouseDown([5, 5]))).toEqual([["hit"]]);
    expect(dispatch(hit(), mouseDown([10, 5]))).toEqual([]);
  });

  it.each([3, 70])("routes a group of %i siblings containing a scissor", (count) => {
    const clip = scissor(0, 0, 10, 10, rectangle(10, 10));
    const siblings: Elem[] = [hit(), clip];
    while (siblings.length < count) siblings.push(rectangle(1, 1));

    expect(dispatch(siblings, mouseDown([5, 5]))).toEqual([["hit"]]);
  });

  it("sizes an unlisted node type from its drawables", () => {
    const foreign = { type: "mystery", drawables: [rectangle(10, 20)] } as unknown as Elem;
    expect(bounds([foreign])).toEqual([10, 20]);
    expect(bounds({ type: "mystery" } as unknown as Elem)).toEqual([0, 0]);
  });
});
