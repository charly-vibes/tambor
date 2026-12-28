/**
 * Purpose: executable contract tests for the typing.model requirement
 *   "typed surface is the core API" — the S-typed app, its effect union
 *   and the negative pins that keep wrong programs from compiling.
 * Responsibilities: drive makeApp from the core barrel with a concrete
 *   effect map; pin with ts-expect-error a misspelled effect type, a
 *   wrong payload, an unknown node tag in a typed view and a wrong value
 *   through a Path<S, number>; assert no side typing module remains.
 * Rationale: openspec/specs/typing-model/spec.md is the design authority.
 *   Rejected programs live in never-invoked code: types erase at runtime.
 */

import { expect, expectTypeOf, it } from "vitest";
// @ts-expect-error node:fs has no type declarations here
import { existsSync } from "node:fs";
import {
  key,
  label,
  makeApp,
  root,
  setPath,
  typedOn,
  type AppEffect,
  type EffectContext,
  type EffectMap,
  type Path,
} from "../src/core.ts";

interface State {
  readonly count: number;
  readonly todos: readonly string[];
}

const $count = key(root<State>(), "count");
const $todos = key(root<State>(), "todos");

const effects = {
  "add-todo": (_ctx, path: Path<State, readonly string[]>, todo: string) => [
    ["update", path, (old: readonly string[]) => [...old, todo]],
  ],
  reset: () => [["set", [["keypath", "count"]], 0]],
} satisfies EffectMap;

function typedApp() {
  const state: State = { count: 0, todos: [] };
  return makeApp({
    state,
    effects,
    view: (s) => {
      expectTypeOf(s).toEqualTypeOf<State>();
      return label(String(s.count));
    },
  });
}

it("type rows verify against the core: the app is S-typed and dispatches its own union", () => {
  const app = typedApp();
  app.dispatch(["set", $count, 2]);
  app.dispatch(["update", $count, (n) => n + 1]);
  app.dispatch(["add-todo", $todos, "milk"]);
  app.dispatch("add-todo", $todos, "eggs");
  app.dispatch([["set", $count, 7], ["add-todo", $todos, "tea"]]);
  app.dispatch([["set", [["keypath", "count"]], 8]]);
  expectTypeOf(app.getState()).toEqualTypeOf<State>();
  expect(app.getState()).toEqual({ count: 8, todos: ["milk", "eggs", "tea"] });
  app.dispatch("reset");
  expect(app.getState().count).toBe(0);
  expectTypeOf<
    Extract<AppEffect<State, typeof effects>, readonly ["add-todo", ...unknown[]]>
  >().toEqualTypeOf<readonly ["add-todo", path: Path<State, readonly string[]>, todo: string]>();
});

it("type rows verify against the core: wrong programs do not compile", () => {
  const app = typedApp();
  function neverRun(): void {
    // @ts-expect-error a misspelled effect type
    app.dispatch(["add-tood", $todos, "milk"]);
    // @ts-expect-error a misspelled effect type inside a batch
    app.dispatch([["sett", $count, 1]]);
    // @ts-expect-error a misspelled bare effect type
    app.dispatch("rest");
    // @ts-expect-error a wrong effect payload
    app.dispatch(["add-todo", $todos, 1]);
    // @ts-expect-error a missing effect argument
    app.dispatch(["add-todo", $todos]);
    // @ts-expect-error a wrong effect payload inside a batch
    app.dispatch([["add-todo", $todos, 1]]);
    // @ts-expect-error an update needs a function
    app.dispatch(["update", $count, "not a function"]);
    // @ts-expect-error a string through a Path<State, number>
    app.dispatch(["set", $count, "many"]);
    // @ts-expect-error a string through a Path<State, number> inside a batch
    app.dispatch([["set", $count, "many"]]);
    // @ts-expect-error a string through a Path<State, number>, type-with-args form
    app.dispatch("set", $count, "many");
    // @ts-expect-error an update function of the wrong type
    app.dispatch(["update", $count, (n: string) => n]);
    // @ts-expect-error a string through a Path<State, number> via setPath
    setPath(app.getState(), $count, "many");
    // @ts-expect-error a path rooted in another state
    app.dispatch(["set", key(root<{ other: number }>(), "other"), 1]);
    // @ts-expect-error an unknown node tag in a typed view
    makeApp({ state: app.getState(), view: () => ({ type: "lable", text: "x" }) });
    // @ts-expect-error the view's state parameter must be the app's state
    makeApp({ state: app.getState(), view: (s: { missing: string }) => label(s.missing) });
  }
  expectTypeOf(neverRun).returns.toBeVoid();
});

it("type rows verify against the core: effects {} closes the union to the builtins", () => {
  const app = makeApp({ state: { n: 0 }, effects: {}, view: () => null });
  app.dispatch(["set", [["keypath", "n"]], 1]);
  function neverRun(): void {
    // @ts-expect-error no custom effect is registered
    app.dispatch(["add-todo"]);
  }
  expectTypeOf(neverRun).returns.toBeVoid();
  expect(app.getState().n).toBe(1);
});

it("type rows verify against the core: on infers the handler parameters", () => {
  const on = typedOn<State, typeof effects>();
  const node = on("add-todo", (path, todo) => {
    expectTypeOf(path).toEqualTypeOf<Path<State, readonly string[]>>();
    expectTypeOf(todo).toEqualTypeOf<string>();
    return [["add-todo", path, todo]];
  });
  expect(node.eventType).toBe("add-todo");
  function neverRun(): void {
    // @ts-expect-error on of an unregistered type
    on("add-tood", () => []);
    // @ts-expect-error on with the wrong parameter types
    on("add-todo", (_path: string) => []);
    // @ts-expect-error the second parameter is checked too
    on("add-todo", (_path, _todo: number) => []);
  }
  expectTypeOf(neverRun).returns.toBeVoid();
});

it("untyped apps keep the open dispatch", () => {
  const app = makeApp({ view: () => null, state: {}, profile: "membrane" });
  app.dispatch(["anything", 1]);
  app.dispatch("anything-else", 2);
  expect(app.profile).toBe("membrane");
  expect(makeApp({ view: () => null }).profile).toBe("strict");
  const registered: EffectContext["profile"] = app.profile;
  expect(registered).toBe("membrane");
});

it("the facade is gone", () => {
  expect(existsSync("src/typing")).toBe(false);
});
