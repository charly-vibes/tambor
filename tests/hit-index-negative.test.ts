// Purpose: a click finds the same handler in a short and in a long list.
// Responsibilities: content moved to negative offsets, on both sides of the
//   64-sibling threshold where routing switches to the spatial index.
// Rationale: pointer_group_index — the index is an optimisation of the
//   reverse linear walk and must agree with it.

import { expect, test } from "vitest";
import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { on, rectangle, spacer, translate } from "../src/views/nodes.ts";

test.each([0, 70])("content at a negative offset is clickable with %i extra siblings", (extra) => {
  const target = translate(10, 10, [
    translate(-20, -20, on("mouse-down", () => [["hit"]], rectangle(15, 15))),
  ]);
  const view = [...Array.from({ length: extra }, () => spacer(0, 0)), target];
  expect(dispatch(view, mouseDown([-5, -5]))).toEqual([["hit"]]);
});
