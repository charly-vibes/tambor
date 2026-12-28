/**
 * Purpose: contract tests for the edges of effect registration and
 *   application (effect.dispatch): refs, uninstall, deferral runaway and
 *   reserved names.
 * Responsibilities: one test per scenario; the seam and textarea appliers
 *   are held to the same ref rule as the dispatcher.
 * Rationale: openspec/specs/effect-dispatch/spec.md is the design
 *   authority; split from effects-transactional.test.ts for file size.
 */

import { expect, it } from "vitest";

import { applyTextareaIntents } from "../src/components/textarea/edit.ts";
import { makeApp, type DispatchCommit, type EffectMap } from "../src/effects/dispatch.ts";
import { makeOpsApp } from "../src/interop/app.ts";
import { defref } from "../src/refs.ts";

const N = [["keypath", "n"]] as const;
const inc = (n: unknown): number => (n as number) + 1;
const add = defref("test/add", (by: number) => (old: unknown) => ((old as number | undefined) ?? 0) + by);
const view = (): null => null;

it("a lane update may be a named-lane-ref", () => {
  const app = makeApp({ view, state: {}, refs: add.refs });
  app.dispatch(["lane", "k", add(2)]);
  app.dispatch(["lane", "k", add(3)]);
  expect(app.getLane()).toEqual({ k: 5 });
});

it("the interop seam applies an update ref", () => {
  const app = makeOpsApp({ state: { n: 1 }, refs: add.refs });
  app.dispatch([["update", ["n"], add(2)]]);
  expect(app.getState()).toEqual({ n: 3 });
});

it("the textarea interpreter applies an update ref", () => {
  const refs = { makers: new Map(Object.entries(add.refs)), now: () => 0 };
  const { state } = applyTextareaIntents({ n: 1 }, [["update", N, add(2)]], { refs });
  expect(state).toEqual({ n: 3 });
});

it("an uninstall-twice leaves a later registration in place", () => {
  const app = makeApp({ view, state: { n: 0 } });
  const map: EffectMap = { bump: () => [["update", N, inc]] };
  const first = app.install!(map);
  first();
  const second = app.install!(map);
  first();
  app.dispatch(["bump"]);
  expect(app.getState()).toEqual({ n: 1 });
  second();
  expect(() => app.dispatch(["bump"])).toThrow("unknown effect type: bump");
});

it("a self-deferring effect fails at the deferral-cap and the app keeps working", () => {
  const commits: DispatchCommit[] = [];
  const app = makeApp({
    view,
    state: { n: 0 },
    effects: { again: (ctx) => (ctx.later([["again"]]), [["update", N, inc]]) },
  });
  app.subscribe!((commit) => commits.push(commit));
  expect(() => app.dispatch(["again"])).toThrow("deferred dispatch cap (1024) exceeded: again");
  /** the dispatch, what it deferred and 1024 queued by deferred ones committed, nothing is left queued */
  expect(app.getState()).toEqual({ n: 1026 });
  expect(commits.at(-1)).toMatchObject({ sequence: 1026, state: { n: 1026 } });
  app.dispatch(["update", N, inc]);
  expect(app.getState()).toEqual({ n: 1027 });
  expect(commits).toHaveLength(1027);
});

it("a wide run of deferrals is not a runaway", () => {
  const app = makeApp({
    view,
    state: { n: 0 },
    effects: {
      fan: (ctx) => {
        for (let i = 0; i < 1500; i++) ctx.later([["update", N, inc]]);
      },
    },
  });
  app.dispatch(["fan"]);
  expect(app.getState()).toEqual({ n: 1500 });
});

it.each(["set", "update", "delete", "get", "lane", "clipboard-copy", "clipboard-cut"])(
  "registering the builtin-name %s is refused",
  (name) => {
    const map: EffectMap = { [name]: () => {} };
    const message = `builtin effect type cannot be registered: ${name}`;
    expect(() => makeApp({ view, effects: map })).toThrow(message);
    expect(() => makeApp({ view }).install!(map)).toThrow(message);
  },
);
