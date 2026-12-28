/**
 * Purpose: views older than the state — a row's events reach that row
 *   or nothing.
 * Rationale: openspec/changes/archive/2026-12-27-portable-handlers, tasks 5.1-5.3 (D12,
 *   D13).
 */

import { expect, test } from "vitest";
import fc from "fast-check";

import { todoApp, todoEffects, todoRows, type TodoState } from "../apps/examples/todo/todo.ts";
import { applyTextareaIntents } from "../src/components/textarea/edit.ts";
import { defaultHandler, makeApp, type Effect, type Profile } from "../src/effects/dispatch.ts";
import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { fromJson, toJson } from "../src/portable.ts";
import { defaultMeasure, type Elem } from "../src/views/model.ts";
import { HOST, TODO_REFS } from "./helpers/todo.ts";

const PROFILES: readonly Profile[] = ["strict", "membrane"];
/** row-local points: the delete X, the checkbox, the description */
const POINTS = [[8, 8], [11, 5], [36, 5]] as const;

function stateOf(count: number): TodoState {
  return {
    todos: Array.from({ length: count }, (_, i) => ({ id: i + 1, description: `todo ${i + 1}`, "complete?": false })),
    "next-todo-text": "",
    "next-todo-id": count + 1,
  };
}

function staleApp(state: TodoState, profile: Profile = "strict") {
  const missing: unknown[] = [];
  const app = makeApp({
    state,
    profile,
    refs: TODO_REFS,
    effects: todoEffects,
    view: (s) => todoApp(s as TodoState),
    handler: (s, effects, ctx) => {
      const edited = applyTextareaIntents(s, effects, { refs: ctx.refs });
      const rest = edited.external.filter(([type]) => type !== "request-focus");
      return defaultHandler(edited.state, rest, ctx) as TodoState;
    },
    onMissingRow: (error) => missing.push(error.value),
  });
  return { app, missing };
}

const carried = (view: Elem) => fromJson(toJson(view), { measure: defaultMeasure }) as Elem;

const press = (row: Elem, point: readonly [number, number]): readonly Effect[] =>
  dispatch(carried(row), mouseDown([...point]), "strict", HOST);

const removal = (id: number): Effect => ["delete", [["keypath", "todos"], ["by-key", "id", id]]];

test("only the row an old view showed may change", () => {
  let changes = 0;
  let refusals = 0;
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 5 }),
      fc.array(fc.nat(4), { maxLength: 3 }),
      fc.array(fc.nat(9), { minLength: 5, maxLength: 5 }),
      fc.nat(4),
      fc.constantFrom(...POINTS),
      (count, removed, order, picked, point) => {
        const initial = stateOf(count);
        const rows = todoRows(initial);
        const shownId = initial.todos[picked % count]!.id;
        const { app, missing } = staleApp(initial);
        for (const id of new Set(removed.map((n) => (n % count) + 1))) app.dispatch([removal(id)]);
        app.dispatch([["update", [["keypath", "todos"]], (todos: TodoState["todos"]) =>
          [...todos].sort((a, b) => order[a.id - 1]! - order[b.id - 1]!)]]);
        const before = app.getState() as TodoState;

        app.dispatch(press(rows[picked % count]!, point));

        const after = app.getState() as TodoState;
        const others = (s: TodoState) => s.todos.filter((t) => t.id !== shownId);
        expect(others(after)).toEqual(others(before));
        if (before.todos.some((t) => t.id === shownId)) {
          changes += after.todos !== before.todos ? 1 : 0;
          expect(missing).toEqual([]);
        } else {
          expect(after).toBe(before);
          refusals += missing.length;
        }
      },
    ),
  );
  expect(changes).toBeGreaterThan(10);
  expect(refusals).toBeGreaterThan(10);
});

test.each(PROFILES)("the row is gone (%s): nothing of the batch applies and the host is told", (profile) => {
  const { app, missing } = staleApp(stateOf(3), profile);
  const old = todoRows(app.getState() as TodoState)[1]!;
  app.dispatch([removal(2)]);
  const before = app.getState();
  let commits = 0;
  app.subscribe!(() => commits++);
  app.dispatch([["set", [["keypath", "next-todo-text"]], "half"], ...press(old, POINTS[0])]);
  expect(app.getState()).toBe(before);
  expect(commits).toBe(0);
  expect(missing).toEqual([2]);
});

test.each(PROFILES)("the row is gone (%s): an extra-only stale intent touches nothing and is reported", (profile) => {
  const { app, missing } = staleApp(stateOf(3), profile);
  const old = todoRows(app.getState() as TodoState)[1]!;
  app.dispatch([removal(2)]);
  const before = app.getState();
  let commits = 0;
  app.subscribe!(() => commits++);
  // the textarea press yields only ::extra scratch writes — refusal must ride the row's by-key steps
  app.dispatch([["set", [["keypath", "next-todo-text"]], "half"], ...press(old, [32, 3])]);
  expect(app.getState()).toBe(before);
  expect(commits).toBe(0);
  expect(missing).toEqual([2]);
});

test("the list changed after the view was made: row 2 goes and row 3 remains", () => {
  const { app } = staleApp(stateOf(3));
  const old = todoRows(app.getState() as TodoState)[1]!;
  app.dispatch([removal(1)]);
  app.dispatch(press(old, POINTS[0]));
  expect((app.getState() as TodoState).todos.map((t) => t.id)).toEqual([3]);
});

test("a removed row's id is not given to the next todo", () => {
  const { app, missing } = staleApp(stateOf(2));
  const old = todoRows(app.getState() as TodoState)[1]!;
  app.dispatch([removal(2)]);
  app.dispatch([["add-todo", [["keypath", "todos"]], "new"]]);
  app.dispatch(press(old, POINTS[0]));
  expect((app.getState() as TodoState).todos.map((t) => t.description)).toEqual(["todo 1", "new"]);
  expect(missing).toEqual([2]);
});
