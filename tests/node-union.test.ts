/**
 * Purpose: the one closed node union (close-view-protocol §1) — backend
 *   primitives, event nodes and the interop constructors are core nodes.
 * Responsibilities: geometry and traversal over every non-view-model node
 *   type, pointer routing over groups holding them on both sides of the
 *   spatial-index threshold, and interop label/vstack as core nodes.
 * Rationale: openspec/changes/close-view-protocol is the design authority.
 */

import { describe, expect, it } from "vitest";

import { dispatch } from "../src/events/dispatch.ts";
import { onBubble, wrapOn } from "../src/events/bubble.ts";
import { mouseDown } from "../src/events/event.ts";
import { label, vstack } from "../src/interop/views.ts";
import { arc, image, rotate, scale, scissor, textCursor, textSelection } from "../src/views/transforms.ts";
import { bounds, button, children, makeNode, on, rectangle, type Elem } from "../src/views/model.ts";

const hit = () => on("mouse-down", () => [["hit"]], rectangle(10, 10));

describe("routing over a scissor holding backend primitives", () => {
  const primitives: readonly (readonly [string, Elem])[] = [
    ["arc", arc(5, 5, 5, 0, 1)],
    ["rotate", rotate(1, rectangle(4, 4))],
    ["scale", scale(2, 2, rectangle(4, 4))],
    ["text-cursor", textCursor(8)],
    ["text-selection", textSelection(8, 8)],
  ];

  const cases = primitives.flatMap(([name, node]) =>
    [3, 70].map((count): [string, number, Elem] => [name, count, node]),
  );

  it.each(cases)("%s in a group of %i", (_name, count, node) => {
    const siblings: Elem[] = [hit(), scissor(0, 0, 10, 10, node)];
    while (siblings.length < count) siblings.push(rectangle(1, 1));

    expect(dispatch(siblings, mouseDown([5, 5]))).toEqual([["hit"]]);
  });
});

/** geometry over the closed union */
it.each([
  ["text-cursor", textCursor(7), [1, 7]],
  ["text-selection", textSelection(6, 3), [6, 3]],
  ["arc", arc(10, 12, 5, 0, 1), [15, 17]],
  ["scale", scale(2, 3, rectangle(4, 5)), [8, 15]],
  ["a mirroring scale", scale(-1, 1, rectangle(4, 5)), [0, 5]],
  ["bubble", onBubble((intents) => intents, rectangle(4, 5)), [4, 5]],
  ["wrap", wrapOn([["key-press", () => []]], rectangle(4, 5)), [4, 5]],
])("bounds %s", (_name, node, size) => {
  expect(bounds(node)).toEqual(size);
});

it("bounds a quarter turn by the part that stays at non-negative coordinates", () => {
  const [w, h] = bounds(rotate(Math.PI / 2, rectangle(4, 5)));
  expect(w).toBeCloseTo(0);
  expect(h).toBeCloseTo(4);
});

it.each([
  ["arc", arc(1, 1, 1, 0, 1)],
  ["text-cursor", textCursor(1)],
  ["text-selection", textSelection(1, 1)],
  ["image", image(1, 1)],
  ["rotate", rotate(1, rectangle(1, 1))],
  ["scale", scale(2, 2, rectangle(1, 1))],
  ["scissor", scissor(0, 0, 1, 1, rectangle(1, 1))],
  ["bubble", onBubble((intents) => intents, rectangle(1, 1))],
  ["wrap", wrapOn([["key-press", () => []]], rectangle(1, 1))],
])("rebuilds %s from its own children", (_name, node) => {
  expect(makeNode(node, children(node))).toEqual(node);
});

/** interop constructors build core nodes */
it("label is a measured core label", () => {
  expect(bounds(label("abc"))).toEqual([3, 1]);
});

it("vstack stacks its children", () => {
  expect(bounds(vstack(label("ab"), label("abcd")))).toEqual([4, 3]);
});

it("a lone nested vstack keeps its offsets", () => {
  const inner = vstack(label("a"), label("b"));
  expect(bounds(vstack(inner))).toEqual(bounds(inner));
});

it("takes a string child as label text", () => {
  expect(bounds(vstack("abc"))).toEqual([3, 1]);
});

it("routes a press to a stacked child", () => {
  const view = vstack(label("ab"), button("go", () => [["go"]]));
  expect(dispatch(view, mouseDown([5, 10]))).toEqual([["go"]]);
});
