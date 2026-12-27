// Purpose: regression coverage for routing over the backend-side image
//   and scissor nodes (tambor-df2m).
// Responsibilities: pointer delivery through a handler wrapping an
//   image and across sibling groups containing a scissor, on both
//   sides of the spatial-index threshold; unlisted node types still
//   throw.
// Rationale: openspec/specs/event-model/spec.md routes by node bounds,
//   so every node a view may legitimately hold needs geometry; unknown
//   types stay loud rather than being sized as empty.

import { describe, expect, it } from "vitest";

import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { image, scissor } from "../src/render/primitives.ts";
import { bounds, on, rectangle, type Elem } from "../src/views/model.ts";

// The backend-side primitives sit outside the Elem union.
const asElem = (node: unknown): Elem => node as Elem;

const hit = () => on("mouse-down", () => [["hit"]], asElem(image(10, 10)));

describe("routing over image and scissor nodes", () => {
  it("delivers a mouse-down inside a wrapped image's box only", () => {
    expect(dispatch(hit(), mouseDown([5, 5]))).toEqual([["hit"]]);
    expect(dispatch(hit(), mouseDown([10, 5]))).toEqual([]);
  });

  it.each([3, 70])("routes a group of %i siblings containing a scissor", (count) => {
    const clip = asElem(scissor(0, 0, 10, 10, rectangle(10, 10)));
    const siblings: Elem[] = [hit(), clip];
    while (siblings.length < count) siblings.push(rectangle(1, 1));

    expect(dispatch(siblings, mouseDown([5, 5]))).toEqual([["hit"]]);
  });

  it("still throws on an unlisted node type", () => {
    expect(() => bounds(asElem({ type: "mystery" }))).toThrow("unreachable node type: mystery");
  });
});
