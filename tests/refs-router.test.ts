/**
 * Purpose: contract tests of portable handlers in the router and the slop
 *   layer.
 * Responsibilities: the env a ref is lent, every handler place, falling
 *   through and unknown names.
 * Rationale: openspec/specs/event-model/spec.md "Handlers may be data".
 *   The test names are the scenario names the .espectacular contracts
 *   select.
 */

import { expect, it, vi } from "vitest";

import { defref, ref, refHost, type RefEnv } from "../src/refs.ts";
import { makeApp } from "../src/effects/dispatch.ts";
import { makeHeadlessApp } from "../src/app/app.ts";
import { onBubble, wrapOn } from "../src/events/bubble.ts";
import { dispatch } from "../src/events/dispatch.ts";
import { keyPress, mouseDown } from "../src/events/event.ts";
import { slopDispatch } from "../src/ui/slop.ts";
import { button, on, spacer } from "../src/views/model.ts";
import { noView, tag, tagWith } from "./helpers/refs.ts";

const silent = defref("t/silent", () => () => undefined);
const tagged = refHost(tag.refs);

it("env lends the wrapped body's answer, the label measure and the clock", () => {
  const probe = defref("t/env", (_d: undefined, env: RefEnv) => () => [
    ["env", env.inner(), env.measure("abc"), env.now()],
  ]);
  const app = makeApp({ view: noView, refs: probe.refs, now: vi.fn().mockReturnValue(7) });
  const view = on("mouse-down", probe(), on("mouse-down", [["below"]], spacer(10, 10)));
  expect(dispatch(view, mouseDown([1, 1]), "strict", app.refs)).toEqual([
    ["env", [["below"]], [3, 1], 7],
  ]);
});

it("a ref answers like the function it names", () => {
  const closure = tagWith("hit");
  const data = tag("hit");
  const body = spacer(10, 10);
  const views = (handler: typeof closure | typeof data) => [
    on("mouse-down", handler, body),
    on("key-press", handler, body),
    button("go", handler),
    on("hit", handler, on("mouse-down", [["hit", 1]], body)),
    wrapOn([["mouse-down", handler]], body),
    onBubble(handler, on("mouse-down", [["x"]], body)),
  ];
  const events = [mouseDown([1, 0]), keyPress("a")];
  for (const event of events) {
    const viaRef = views(data).map((view) => dispatch(view, event, "strict", tagged));
    const viaClosure = views(closure).map((view) => dispatch(view, event));
    // wrap and bubble receive functions and lists, so compare by shape
    expect(JSON.stringify(viaRef)).toBe(JSON.stringify(viaClosure));
  }
});

it("a ref can decline an event", () => {
  const host = refHost(silent.refs);
  const below = on("mouse-down", [["below"]], spacer(10, 10));
  for (const top of [on("mouse-down", silent(), spacer(10, 10)), on("mouse-down", [], spacer(10, 10))]) {
    expect(dispatch([below, top], mouseDown([1, 1]), "strict", host)).toEqual([["below"]]);
  }
  const touch = { ...mouseDown([1, 1]), pointerType: "touch" as const };
  expect(slopDispatch(on("mouse-down", tag("slop"), spacer(10, 10)), touch, "strict", tagged)).toEqual([
    ["slop", [1, 1], touch],
  ]);
});

it("an unknown name fails loudly", () => {
  const view = on("mouse-down", ref("nobody/knows"), spacer(10, 10));
  const app = makeHeadlessApp({ view: () => view });
  expect(() => app.send(mouseDown([1, 1]))).toThrow("nobody/knows");
});
