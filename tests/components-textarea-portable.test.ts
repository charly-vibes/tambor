/**
 * Purpose: the textarea as data — both profiles survive JSON, and a
 *   host using applyTextareaIntents alone keeps cursor moves.
 * Rationale: openspec/changes/archive/2026-12-27-portable-handlers, tasks 3.3.
 */

import { expect, test } from "vitest";

import { textarea, textareaRefs } from "../src/components/textarea/textarea.ts";
import { applyTextareaIntents } from "../src/components/textarea/edit.ts";
import { dispatch } from "../src/events/dispatch.ts";
import { keyPress, mouseDown } from "../src/events/event.ts";
import { refHost } from "../src/refs.ts";
import { defaultMeasure } from "../src/views/model.ts";
import { harnessState, propsOf } from "./helpers/textarea.ts";

const HOST = refHost(textareaRefs, () => 0);

/** click x and the cursor it lands on: unit measure, then fixed 8-wide metrics */
const CASES = [["membrane", 8, 3], ["extended", 13, 1]] as const;

test.each(CASES)("%s: a JSON round trip changes no intent", (profile, x, cursor) => {
  const state = harnessState("hello", { cursor: 2 }, [["keypath", "text"]]);
  const view = textarea({ ...propsOf(state, { profile }), indexForPosition: undefined, font: null } as never);
  const carried = JSON.parse(JSON.stringify(view, (key, v: unknown) => {
    if (typeof v === "function" && key !== "measure") throw new Error(`closure at ${key}`);
    return v;
  }), (_key, v: unknown) =>
    (v as { type?: unknown } | null)?.type === "label" ? { ...(v as object), measure: defaultMeasure } : v,
  ) as typeof view;
  for (const event of [mouseDown([x, 3]), keyPress("x"), keyPress("left")]) {
    const intents = dispatch(view, event, "strict", HOST);
    expect(intents.length).toBeGreaterThan(0);
    expect(dispatch(carried, event, "strict", HOST)).toEqual(intents);
  }
  const moved = applyTextareaIntents(state, dispatch(view, mouseDown([x, 3]), "strict", HOST));
  expect(moved.state["textarea-state"].cursor).toBe(cursor);
});
