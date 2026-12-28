/**
 * Purpose: contract tests of portable handlers — a ref is a function
 *   written as data, resolved through the app's own registry.
 * Responsibilities: the ref forms and registry, the update effect, filter
 *   paths and a scrollbar drag held in state; the router is covered by
 *   refs-router.test.ts.
 * Rationale: openspec/specs/effect-dispatch/spec.md "Update functions may
 *   be refs" and "State stays plain data", openspec/specs/state-paths/
 *   spec.md "Filter predicates may be refs". The test names are the
 *   scenario names the .espectacular contracts select.
 */

import { expect, it, vi } from "vitest";

import { defref, fnOf, ref, refHost } from "../src/refs.ts";
import { makeApp } from "../src/effects/dispatch.ts";
import { key, root, select, setPath, type Path } from "../src/effects/paths.ts";
import { makeHeadlessApp } from "../src/app/app.ts";
import { topEventHandler, SCROLL_STATE_PATH } from "../src/app/top.ts";
import { verticalScrollbar, scrollbarRefs } from "../src/components/scrollview/scrollbar.ts";
import { not as negate } from "../src/components/select/dropdown.ts";
import { applyTextareaIntents } from "../src/components/textarea/edit.ts";
import { isFocused } from "../src/components/textarea/textarea.ts";
import { mouseDown, mouseMove, mouseUp } from "../src/events/event.ts";
import { on, spacer, type Vec2 } from "../src/views/model.ts";
import { noView, tag } from "./helpers/refs.ts";

/** Node builtin, typed here: the lib is ES2022 only. */
declare const structuredClone: <T>(value: T) => T;

const not = defref("t/not", () => negate);
const done = defref("t/done", (d: { done: boolean }) => (x: unknown) => (x as Todo).done === d.done);

interface Todo {
  readonly text: string;
  readonly done: boolean;
}

const tagged = refHost(tag.refs);

it("fnOf takes a closure, a list and a ref", () => {
  const closure = vi.fn();
  expect(fnOf(closure)).toBe(closure);
  expect(fnOf([["b"]])("ignored")).toEqual([["b"]]);
  expect(fnOf(ref("t/tag", "c"), tagged)(1)).toEqual([["c", 1]]);
  expect(() => fnOf(ref("t/missing"), tagged)).toThrow("t/missing");
  expect(() => fnOf(ref("t/tag"))).toThrow("t/tag");
});

it("a name may mean different things in two apps and only one thing in one", () => {
  const other = defref("t/tag", () => () => [["other"]]);
  const first = makeApp({ view: noView, refs: tag.refs });
  const second = makeApp({ view: noView, refs: [other.refs, not.refs] });
  expect(fnOf(tag("one"), first.refs)()).toEqual([["one"]]);
  expect(fnOf(tag("one"), second.refs)()).toEqual([["other"]]);
  expect(() => makeApp({ view: noView, refs: [tag.refs, other.refs] })).toThrow("t/tag");
});

it("a named update", () => {
  const app = makeApp({ view: noView, state: { flag: true }, refs: not.refs, effects: {} });
  app.dispatch(["update", key(root<{ flag: boolean }>(), "flag"), not()]);
  expect(app.getState()).toEqual({ flag: false });
});

it("a headless app routes and applies refs", () => {
  const view = on("mouse-down", [["update", [["keypath", "flag"]], not()]], spacer(10, 10));
  const app = makeHeadlessApp({ state: { flag: true }, view: () => view, refs: not.refs });
  app.send(mouseDown([1, 1]));
  expect(app.getState()).toEqual({ flag: false });
});

const todos: readonly Todo[] = [
  { text: "a", done: true },
  { text: "b", done: false },
];
const OPEN: Path = [["keypath", "todos"], ["filter", done({ done: false })], ["nth", 0]];

it("equal filtered paths", () => {
  const host = refHost(done.refs);
  const [first, second] = [OPEN, structuredClone(OPEN)];
  expect(first[1]).not.toBe(second[1]);
  expect(isFocused(first, second)).toBe(true);
  expect(isFocused(first, [["keypath", "todos"], ["filter", done({ done: true })], ["nth", 0]])).toBe(false);
  expect(select({ todos }, first, host)).toBe(todos[1]);
  expect(setPath({ todos }, [...second, ["keypath", "text"]], "B", host).todos[1]?.text).toBe("B");
});

it("filter refs resolve in effects and in the textarea interpreter", () => {
  const app = makeApp({ view: noView, state: { todos }, refs: done.refs });
  app.dispatch(["set", [...OPEN, ["keypath", "text"]], "B"]);
  expect((app.getState() as { todos: Todo[] }).todos[1]?.text).toBe("B");

  const text: Path = [...OPEN, ["keypath", "text"]];
  const host = refHost([done.refs, not.refs]);
  const { state } = applyTextareaIntents(
    { todos, extra: { cursor: 1, "select-cursor": null } },
    [
      ["insert-text", "!", text, [["keypath", "extra"]]],
      ["update", [...OPEN, ["keypath", "done"]], not()],
    ],
    { refs: host },
  );
  expect(state.todos[1]).toEqual({ text: "b!", done: true });
});

it("state survives a clone during a drag", () => {
  const $offset: Path = [["keypath", "offset"]];
  const app = makeApp({
    state: { offset: [0, 0] as Vec2 },
    refs: scrollbarRefs,
    view: (state) =>
      verticalScrollbar({
        offset: (state as { offset: Vec2 }).offset,
        total: [40, 200],
        viewport: [40, 100],
        $offset,
      }),
  });
  // press then move, the state replaced by its clone after each
  for (const event of [mouseDown([43, 10]), mouseMove([43, 30])]) {
    app.dispatch(topEventHandler(app.getState(), app.view(), event, app));
    app.dispatch(["set", [], structuredClone(app.getState())]);
  }
  expect(select(app.getState(), $offset)).toEqual([0, 30]);
  app.dispatch(topEventHandler(app.getState(), app.view(), mouseUp([43, 30]), app));
  expect(select(app.getState(), SCROLL_STATE_PATH)).toBeNull();
});
