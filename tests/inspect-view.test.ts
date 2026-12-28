// Purpose: contract tests for inspectView, the read-only view-tree
//   projection used by tests and debugging.
// Responsibilities: JSON round trip, reported node facts, handlers never
//   called, stable and row-local output on the todo view, and unknown
//   node types.
// Rationale: views hold functions, so these tests pin the projection a
//   caller can print and compare (ticket tambor-feom).

import { expect, it, vi } from "vitest";

import { inspectView, type ViewReport } from "../src/views/inspect.ts";
import { button, keyed, label, on, translate, type Elem } from "../src/views/model.ts";
import { onBubble, wrapOn } from "../src/events/bubble.ts";
import { todoApp, todoState, type TodoState } from "../apps/examples/todo/todo.ts";

/**
 * The todo view is wrap > body group > ..., with the translated list
 * group last in the body; rows sit at the even indices of the list.
 */
function listOf(view: ViewReport): ViewReport {
  return view.children[0]!.children.at(-1)!.children[0]!;
}

/** Change the second todo only. */
function withSecondTodo(change: Partial<TodoState["todos"][number]>): TodoState {
  const state = todoState();
  return {
    ...state,
    todos: state.todos.map((todo, i) => (i === 1 ? { ...todo, ...change } : todo)),
  };
}

// The whole report with the second row blanked out.
function withoutSecondRow(view: ViewReport): unknown {
  const copy = JSON.parse(JSON.stringify(view)) as ViewReport;
  (listOf(copy).children as (ViewReport | null)[])[2] = null;
  return copy;
}

it("reports type, key, text, bounds, event names and children without calling handlers", () => {
  const handler = vi.fn();
  const view = wrapOn(
    [["key-press", handler]],
    onBubble(
      handler,
      translate(3, 4, on("mouse-down", handler, keyed("row-1", label("hello")))),
      button("go", handler),
      button("idle"),
      null,
    ),
  );

  const report = inspectView(view)!;

  expect(handler).not.toHaveBeenCalled();
  expect(report).toMatchObject({ type: "wrap", events: ["key-press"] });
  const bubble = report.children[0]!;
  expect(bubble.type).toBe("bubble");
  const [moved, go, idle, nothing] = bubble.children;
  expect(moved).toMatchObject({ type: "translate", bounds: { x: 3, y: 4, width: 5, height: 1 } });
  const clickable = moved!.children[0]!;
  expect(clickable).toMatchObject({ type: "handler", events: ["mouse-down"] });
  expect(clickable.children[0]).toMatchObject({ type: "keyed", key: "row-1" });
  expect(clickable.children[0]!.children[0]).toMatchObject({ type: "label", text: "hello" });
  expect(go).toMatchObject({ type: "button", text: "go", events: ["mouse-down"] });
  expect(idle).toMatchObject({ type: "button", text: "idle", events: [] });
  expect(nothing).toBeNull();
});

it("survives a JSON round trip unchanged, including a negative-zero offset", () => {
  for (const view of [todoApp(todoState()), translate(0, -0, label("a"))]) {
    const report = inspectView(view);
    expect(JSON.parse(JSON.stringify(report))).toStrictEqual(report);
  }
});

it("gives the same result twice for the todo view", () => {
  expect(inspectView(todoApp(todoState()))).toStrictEqual(inspectView(todoApp(todoState())));
});

it.each([
  ["complete flag", { "complete?": true }],
  ["description", { description: "sec0nd" }],
])("changing one todo's %s changes only that row's part", (_name, change) => {
  const before = inspectView(todoApp(todoState()))!;
  const after = inspectView(todoApp(withSecondTodo(change)))!;

  expect(listOf(after).children[2]).not.toEqual(listOf(before).children[2]);
  expect(withoutSecondRow(after)).toStrictEqual(withoutSecondRow(before));
});

it("reports an unknown node type as unknown and does not throw", () => {
  const foreign = { type: "mystery", drawables: [label("inside")] };
  const view = [translate(1, 2, foreign as unknown as Elem), label("next")];

  const report = inspectView(view)!;

  const unknown = report.children[0]!.children[0]!;
  expect(unknown).toMatchObject({ type: "unknown", bounds: null, events: [] });
  expect(unknown.children[0]).toMatchObject({ type: "label", text: "inside" });
  // containers of an unmeasurable node have no bounds; siblings keep theirs
  expect(report.bounds).toBeNull();
  expect(report.children[1]!.bounds).toEqual({ x: 0, y: 0, width: 4, height: 1 });
});
