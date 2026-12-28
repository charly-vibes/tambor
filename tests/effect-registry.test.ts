// Purpose: contract tests for the per-app effect registry
//   (effect.dispatch registry_global).
// Responsibilities: an app resolves only its own effect maps, a type
//   shared by two composed maps throws, importing a component installs
//   nothing, and workerEffectEffects installs into an app.
// Rationale: openspec/specs/effect-dispatch/spec.md is the design
//   authority; split from effect-dispatch.test.ts to keep both small.

import { afterEach, expect, it, vi } from "vitest";

import { makeApp, type AppOptions, type EffectFn } from "../src/effects/dispatch.ts";
import "../src/components/select/dropdown.ts";
import { makeWorkerEffect } from "../src/components/worker_effect/client.ts";
import { workerEffectEffects } from "../src/components/worker_effect/effect.ts";

const noopView: AppOptions["view"] = () => null;

/** Silences and records the unknown-effect report. */
const muteTap = () => vi.spyOn(console, "log").mockImplementation(() => {});

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * p_registry — derives_from: effect.dispatch.registry_global
 * generator: an app with a one-entry effects map — predicate: its type
 * dispatches, the function is directly callable, and a second app
 * without the map reports the type as unknown
 */
it("p_registry: the app's own map dispatches; another app does not see it", () => {
  const tap = muteTap();
  const calls: unknown[][] = [];
  const probe: EffectFn = (_dispatch, x, y) => {
    calls.push([x, y]);
    return "done";
  };
  const app = makeApp({ effects: { probe }, view: noopView, state: {} });
  app.dispatch(["probe", 1, 2]);
  // callable directly for isolated tests
  expect(probe((() => {}) as never, 3, 4)).toBe("done");
  makeApp({ view: noopView, state: {} }).dispatch(["probe", 5, 6]);
  expect(calls).toEqual([[1, 2], [3, 4]]);
  expect(tap).toHaveBeenCalledWith("unknown effect type: probe");
});

it("two apps with different maps resolve their own effects under one type", () => {
  const writes = (value: string): EffectFn => (dispatch) =>
    dispatch(["set", [["keypath", "by"]], value]);
  const first = makeApp({ effects: { a: writes("a1"), b: writes("b1") }, view: noopView, state: {} });
  const second = makeApp({ effects: { a: writes("a2") }, view: noopView, state: {} });
  first.dispatch(["a"]);
  second.dispatch(["a"]);
  expect([first.getState(), second.getState()]).toEqual([{ by: "a1" }, { by: "a2" }]);
  first.dispatch(["b"]);
  expect(first.getState()).toEqual({ by: "b1" });
});

it("a type shared by two composed maps throws at makeApp, naming it", () => {
  const noop: EffectFn = () => undefined;
  expect(() => makeApp({ effects: [{ a: noop, clash: noop }, { clash: noop }], view: noopView }))
    .toThrow("duplicate effect type: clash");
});

it("importing a component module installs nothing", () => {
  muteTap();
  const app = makeApp({ view: noopView, state: {} });
  app.dispatch(["select", [["keypath", "x"]], 1]);
  expect(app.getState()).toEqual({});
});

it("workerEffectEffects installs the spawn effect in an app", async () => {
  const replies: unknown[] = [];
  const client = makeWorkerEffect("./worker-effect.js", { double: (n) => (n as number) * 2 });
  const app = makeApp({
    view: noopView,
    effects: [
      workerEffectEffects(client),
      { "worker-effect-reply": (_dispatch, _id, value) => replies.push(value) },
    ],
  });
  app.dispatch(["worker-effect", "double", 21]);
  await expect.poll(() => replies).toEqual([42]);
});
