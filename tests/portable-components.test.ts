/**
 * Purpose: every shipped component renders with no closure of its own.
 * Responsibilities: one case per directory of src/components, each
 *   rendering its components in the states that hold handlers; a
 *   directory without a case fails.
 * Rationale: openspec/specs/event-model/spec.md "Shipped components are
 *   portable".
 */

import { expect, it } from "vitest";
/** Node builtins are typed at the use site: @types/node is not a dependency. */
// @ts-expect-error node builtin
import { readdirSync } from "node:fs";

import { makeHeadlessApp } from "../src/app/app.ts";
import { canvasLayer } from "../src/components/canvas_layer/index.ts";
import { button, checkbox, hoverRefs, onHover } from "../src/components/hover/hover.ts";
import { memo } from "../src/components/memo/memo.ts";
import { counter } from "../src/components/numeric/counter.ts";
import { slider } from "../src/components/numeric/slider.ts";
import { pinnedPanel } from "../src/components/pinned_panel/index.ts";
import { appendSeries, boundedSeries, newestSeries } from "../src/components/ring_buffer/ring_buffer.ts";
import { dragScrollf } from "../src/components/scrollview/gates.ts";
import { dropdown } from "../src/components/select/dropdown.ts";
import { hoverKey } from "../src/components/select/hover.ts";
import { initialTextareaExtra } from "../src/components/textarea/edit.ts";
import { textarea } from "../src/components/textarea/textarea.ts";
import { mouseMove } from "../src/events/event.ts";
import { call, render, type ComponentCall } from "../src/model/component.ts";
import { closures } from "../src/portable.ts";
import type { Path } from "../src/effects/paths.ts";
import { label, on, rectangle, type Elem } from "../src/views/model.ts";
import { svView } from "./helpers/scrollview.ts";
import { vlView } from "./helpers/virtual_list.ts";

const at = (key: string): Path => [["keypath", key]];
const view = (c: ComponentCall): Elem => render(c) as Elem;

/** The view after a move over it, so the hover state is what an app holds. */
function hovered(of: (state: Record<string, unknown>) => ComponentCall): Elem {
  const app = makeHeadlessApp({
    view: (s) => view(of(s as Record<string, unknown>)),
    state: { "::extra": {} },
    refs: hoverRefs,
  });
  app.send(mouseMove([1, 1]));
  return app.render();
}

const scratch = (s: Record<string, unknown>) => ({ extra: s["::extra"], $extra: at("::extra") });
const press = [["set", ["pressed"], true]] as const;
const wrapped = () => on("mouse-down", press, rectangle(10, 10));

const slide = (mdown: boolean) =>
  view(call(slider, { num: 5, min: 0, max: 50, "mdown?": mdown, $num: at("num"), "$mdown?": at("mdown") }));

const select = (open: boolean) =>
  view(
    call(dropdown, {
      selected: "a",
      options: [["a", "Ay"], ["b", "Bee"]],
      $selected: at("selected"),
      "open?": open,
      "$open?": at("open"),
      extra: { [hoverKey("b")]: true },
    }),
  );

const pinned = (offset: number) =>
  view(
    call(
      pinnedPanel,
      { "activation-range": [0, 50], body: wrapped() },
      { context: { scroll: [0, offset] }, $context: at("::context") },
    ),
  );

/** focused, with a selection and a drag in progress */
const edited = (profile: "membrane" | "extended") =>
  textarea({
    text: "hello\nworld",
    textPath: at("text"),
    extraPath: at("textarea-state"),
    focus: at("text"),
    state: initialTextareaExtra({ cursor: 3, "select-cursor": 1, "down-pos": [0, 0] }),
    font: null,
    profile,
    ...(profile === "extended" && { variant: "light" as const, metrics: { lineHeight: 1 } }),
  });

const series = appendSeries(boundedSeries<string>(3), ["a", "b", "c", "d"]);

/** One case per directory of src/components: what it puts in a view. */
const CASES: Readonly<Record<string, () => readonly unknown[]>> = {
  canvas_layer: () => [canvasLayer({ name: "dots", width: 4, height: 4, draw: wrapped })("points")],
  hover: () => [
    view(button("press", press)),
    hovered((s) => button("press", press, scratch(s))),
    view(checkbox({ checked: true, $checked: at("on") })),
    hovered((s) => onHover(wrapped, { callsite: scratch(s) })),
  ],
  memo: () => [memo((n: { num: number }) => view(call(counter, { num: n.num, $num: at("num") })))({ num: 1 })],
  numeric: () => [view(call(counter, { num: 1, min: 0, max: 2, $num: at("num") })), slide(false), slide(true)],
  pinned_panel: () => [pinned(10), pinned(80)],
  /** a store, not a view: the series itself is state, its items are drawn */
  ring_buffer: () => [series, newestSeries(series, 2).map((item) => label(item))],
  scrollview: () => [
    svView({ offset: [10, 20], viewport: [100, 100], body: [wrapped(), rectangle(500, 500)] }),
    dragScrollf([500, 500], [100, 100], at("offset")),
  ],
  select: () => [select(false), select(true)],
  textarea: () => [edited("membrane"), edited("extended")],
  virtual_list: () => [vlView({ count: 100, rowHeight: 16, offset: [0, 40], viewport: [200, 200] })],
  /** no view of its own: its spawn effect is what a handler returns */
  worker_effect: () => [on("mouse-down", [["worker-effect", "sum", [1, 2]]], rectangle(10, 10))],
};

it("portable input gives a portable view: every component directory has a case", () => {
  expect(Object.keys(CASES).sort()).toEqual(
    readdirSync("src/components", { withFileTypes: true })
      .filter((e: { isDirectory(): boolean; name: string }) => e.isDirectory())
      .map((e: { isDirectory(): boolean; name: string }) => e.name)
      .sort(),
  );
});

it.each(Object.entries(CASES))("portable input gives a portable view: %s", (_name, views) => {
  for (const each of views()) expect(closures(each)).toEqual([]);
});

it("a hovered button is rendered hovered", () => {
  expect(JSON.stringify(hovered((s) => button("press", press, scratch(s))))).toContain("rounded-rectangle");
});
