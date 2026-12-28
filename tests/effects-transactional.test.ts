/**
 * Purpose: contract tests for transactional dispatch (effect.dispatch):
 *   the strict/membrane profile, returned follow-up effects, rollback
 *   and ctx.later.
 * Responsibilities: one test per scenario the dispatcher promises about
 *   what a failing, composing or deferred batch leaves observable —
 *   state, lane, commit sequence and scheduled frames.
 * Rationale: openspec/specs/effect-dispatch/spec.md is the design
 *   authority; split from effect-dispatch.test.ts, which mirrors the
 *   property rows.
 */

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  makeApp,
  type App,
  type AppOptions,
  type DispatchCommit,
  type Effect,
  type EffectContext,
  type EffectMap,
  type Profile,
} from "../src/effects/dispatch.ts";
import { makeWorkerEffect } from "../src/components/worker_effect/client.ts";
import { workerEffectEffects } from "../src/components/worker_effect/effect.ts";

const N = [["keypath", "n"]] as const;
const inc = (n: unknown): number => (n as number) + 1;
const bump: Effect = ["update", N, inc];
const boom: Effect = [
  "update",
  N,
  () => {
    throw new Error("boom");
  },
];
const PROFILES: readonly Profile[] = ["strict", "membrane"];

let frames: (() => void)[] = [];

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function watched(options: Partial<AppOptions> = {}): { app: App; commits: DispatchCommit[] } {
  const app = makeApp({ view: () => null, state: { n: 0 }, ...options });
  const commits: DispatchCommit[] = [];
  app.subscribe!((commit) => commits.push(commit));
  return { app, commits };
}

/** An app whose "grab" effect hands the effect context out to the test. */
function grabbing(effects: EffectMap = {}, options: Partial<AppOptions> = {}) {
  let ctx: EffectContext | undefined;
  const grab: EffectMap = { grab: (c) => void (ctx = c) };
  const rig = watched({ ...options, effects: [grab, effects] });
  rig.app.dispatch(["grab"]);
  rig.commits.length = 0;
  frames.length = 0;
  return { ...rig, ctx: ctx! };
}

it("strict unknown type throws before any effect applies", () => {
  const copied: string[] = [];
  const { app, commits } = watched({ backend: { copyToClipboard: (t) => copied.push(t) } });
  expect(() => app.dispatch([["clipboard-copy", "x"], bump, ["frobnicate"]])).toThrow(
    "unknown effect type: frobnicate",
  );
  expect(app.getState()).toEqual({ n: 0 });
  expect([copied, commits, frames]).toEqual([[], [], []]);
});

it("strict path miss throws naming the path; absent writes still create", () => {
  const state = { todos: [{ t: "a" }], n: 0 };
  const { app, commits } = watched({ state });
  const misses: readonly Effect[] = [
    ["delete", [["keypath", "nope"]]],
    ["delete", [["keypath", "todos"], ["nth", 1]]],
    ["delete", [["keypath", "gone"], ["keypath", "deeper"]]],
    ["set", [["keypath", "todos"], ["nth", 7], ["keypath", "t"]], "hole"],
    ["update", [["keypath", "todos"], ["nth", -1]], (x: unknown) => x],
  ];
  for (const miss of misses) {
    expect(() => app.dispatch([bump, miss])).toThrow(`path miss: ${JSON.stringify(miss[1])}`);
  }
  expect(app.getState()).toBe(state);
  expect(commits).toEqual([]);
  app.dispatch([["set", [["keypath", "new"], ["keypath", "k"]], 1], ["set", [["keypath", "todos"], ["nth", 1]], 2]]);
  expect(app.getState()).toEqual({ todos: [{ t: "a" }, 2], n: 0, new: { k: 1 } });
});

it("membrane keeps silent path misses", () => {
  const { app } = watched({ profile: "membrane" });
  vi.spyOn(console, "log").mockImplementation(() => {});
  app.dispatch([["delete", [["keypath", "nope"]]], ["frobnicate"], bump]);
  expect(app.getState()).toEqual({ n: 1 });
});

it.each(PROFILES)("expansion cap names the cycle (%s)", (profile) => {
  const { app, commits } = watched({
    profile,
    effects: { ping: () => [bump, ["pong"]], pong: () => [["ping"]] },
  });
  expect(() => app.dispatch(["ping"])).toThrow(/expansion cap \(1024\) exceeded: (ping -> pong -> ping|pong -> ping -> pong)/);
  expect(app.getState()).toEqual({ n: 0 });
  expect(commits).toEqual([]);
});

it("a wide batch of registered effects is not a cycle", () => {
  const { app } = watched({ effects: { tick: () => [bump] } });
  app.dispatch(Array.from({ length: 1500 }, () => ["tick"]));
  expect(app.getState()).toEqual({ n: 1500 });
});

it("expansion is breadth-first: plain effects apply in batch order, follow-ups after", () => {
  const seen: unknown[] = [];
  const push = (v: string): Effect => ["update", [["keypath", "log"]], (log: unknown) => [...(log as string[]), v]];
  const { app, commits } = watched({
    state: { log: [] },
    effects: {
      a: () => {
        seen.push("a");
        return [push("a1"), ["b"]];
      },
      b: () => [push("b1")],
    },
  });
  app.dispatch([["a"], push("plain")]);
  expect(app.getState()).toEqual({ log: ["plain", "a1", "b1"] });
  expect([commits.length, frames.length, seen.length]).toEqual([1, 1, 1]);
});

it.each([
  ["update fn", boom],
  ["path miss", ["delete", [["keypath", "nope"]]]],
  ["unknown type", ["frobnicate"]],
])("throwing batch rolls back (%s)", (_name, failing) => {
  const { app, commits } = watched();
  app.dispatch([bump]);
  const before = app.getState();
  frames.length = 0;
  expect(() => app.dispatch([["set", [["keypath", "a"]], 2], failing as Effect])).toThrow();
  expect(app.getState()).toBe(before);
  expect(commits.map((c) => c.sequence)).toEqual([1]);
  expect(frames).toHaveLength(0);
});

it("a custom handler throwing mid-batch rolls the whole dispatch back", () => {
  const cellRef = { value: { n: 0 } as unknown };
  const app = makeApp({
    view: () => null,
    cell: cellRef,
    handler: (state, effects) => {
      if (effects[0]![0] === "die") throw new Error("die");
      return { n: inc((state as { n: number }).n) };
    },
  });
  expect(() => app.dispatch([["step"], ["die"]])).toThrow("die");
  expect([app.getState(), cellRef.value]).toEqual([{ n: 0 }, { n: 0 }]);
  app.dispatch([["step"], ["step"]]);
  expect(cellRef.value).toEqual({ n: 2 });
});

it("lane writes ride the transaction", () => {
  const { app, commits } = watched();
  app.dispatch(["lane", "pan", () => 1]);
  expect(() => app.dispatch([["lane", "pan", () => 2], ["lane", "drag", () => 3], boom])).toThrow("boom");
  expect(app.getLane()).toEqual({ pan: 1 });
  expect("drag" in app.getLane()).toBe(false);
  expect(commits).toHaveLength(1);
  expect(frames).toHaveLength(0);
});

it("deferred reply is observed: a new commit and one repaint", () => {
  const { app, commits, ctx } = grabbing();
  ctx.later([["set", N, 42]]);
  expect(app.getState()).toEqual({ n: 42 });
  expect(commits.map((c) => c.sequence)).toEqual([2]);
  expect(frames).toHaveLength(1);
});

it("later during a dispatch runs after its commit, in FIFO order", () => {
  const { app, commits } = watched({
    state: { n: 0, log: "" },
    effects: {
      defer: (ctx, tag) => {
        ctx.later([["update", [["keypath", "log"]], (s: unknown) => `${s as string}${tag as string}`]]);
      },
    },
  });
  app.subscribe!((commit) => {
    if (commit.sequence === 1) app.dispatch(["defer", "c"]);
  });
  app.dispatch([["defer", "a"], ["defer", "b"], bump]);
  expect(commits.map((c) => (c.state as { log: string }).log)).toEqual(["", "a", "ab", "ab", "abc"]);
});

it("later during commit delivery queues instead of reentering", () => {
  const { app, commits, ctx } = grabbing();
  const order: string[] = [];
  app.subscribe!((commit) => {
    if (commit.sequence === 2) ctx.later([bump]);
    order.push(`first ${commit.sequence}`);
  });
  app.subscribe!((commit) => order.push(`second ${commit.sequence}`));
  app.dispatch([bump]);
  expect(order).toEqual(["first 2", "second 2", "first 3", "second 3"]);
  expect(commits).toHaveLength(2);
});

it("later queued by a rolled-back dispatch is cancelled; a late reply still runs", () => {
  const { app, commits, ctx } = grabbing({ defer: (c) => c.later([["set", N, 99]]) });
  expect(() => app.dispatch([["defer"], boom])).toThrow("boom");
  expect(app.getState()).toEqual({ n: 0 });
  expect(commits).toEqual([]);
  ctx.later([bump]);
  expect(app.getState()).toEqual({ n: 1 });
});

it("a reentrant dispatch from an update fn is not lost to the swap", () => {
  const { app, commits } = watched({ state: { n: 0, a: 0 } });
  app.dispatch([
    [
      "update",
      N,
      (n: unknown) => {
        app.dispatch(["set", [["keypath", "a"]], 1]);
        return inc(n);
      },
    ],
  ]);
  expect(app.getState()).toEqual({ n: 1, a: 1 });
  expect(commits.map((c) => c.sequence)).toEqual([1, 2]);
});

it("a queued dispatch that throws does not strand the ones behind it", () => {
  const { app } = watched({
    effects: {
      defer: (ctx) => {
        ctx.later([boom]);
        ctx.later([bump]);
      },
    },
  });
  expect(() => app.dispatch(["defer"])).toThrow("boom");
  expect(app.getState()).toEqual({ n: 1 });
});

it("later after dispose is inert and throws under strict", () => {
  const strict = grabbing();
  strict.app.dispose!();
  expect(() => strict.ctx.later([bump])).toThrow("dispatch after dispose: update");
  const membrane = grabbing({}, { profile: "membrane" });
  const tap = vi.spyOn(console, "log").mockImplementation(() => {});
  membrane.app.dispose!();
  membrane.ctx.later([bump]);
  expect(tap).toHaveBeenCalledWith("dispatch after dispose ignored: update");
  for (const rig of [strict, membrane]) {
    expect(rig.app.getState()).toEqual({ n: 0 });
    expect(rig.commits).toEqual([]);
  }
  expect(frames).toHaveLength(0);
});

it("an async worker reply produces a commit and one repaint", async () => {
  const client = makeWorkerEffect("./worker-effect.js", { double: (n) => (n as number) * 2 });
  const { app, commits } = watched({
    effects: [workerEffectEffects(client), { "worker-effect-reply": (_ctx, _id, value) => [["set", N, value]] }],
  });
  app.dispatch(["worker-effect", "double", 21]);
  await expect.poll(() => app.getState()).toEqual({ n: 42 });
  // the spawn batch, then the reply: each one commit and one repaint
  expect(commits.map((c) => c.sequence)).toEqual([1, 2]);
  expect(frames).toHaveLength(2);
});

it("success commits and repaints once, follow-ups included", () => {
  const { app, commits } = watched({ effects: { twice: () => [bump, bump] } });
  app.dispatch([["twice"], bump]);
  expect(app.getState()).toEqual({ n: 3 });
  expect(commits.map((c) => c.state)).toEqual([{ n: 3 }]);
  expect(frames).toHaveLength(1);
});

it("lane-only batch commits and schedules no repaint", () => {
  const { app, commits } = watched();
  app.dispatch([["lane", "pan", () => 1]]);
  expect(commits.map((c) => c.changes)).toEqual([{ kind: "unknown", reason: "lane-only batch" }]);
  expect(frames).toHaveLength(0);
});
