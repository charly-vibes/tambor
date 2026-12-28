// @vitest-environment jsdom
// Purpose: app disposal closes the dispatch loop (effect.dispatch, the
//   "App disposal closes the dispatch loop" requirement).
// Responsibilities: a disposed app changes no state, publishes no commit
//   and schedules no repaint; disposing twice is a no-op; scheduled
//   repaints (the app's and its mount's) never derive or draw.
// Rationale: openspec/changes/move-app-state-into-app tasks §4, design D4:
//   post-dispose dispatch is a reported no-op under the membrane profile
//   (strict throws: tests/effects-transactional.test.ts).

import { afterEach, expect, it, vi } from "vitest";

import { makeApp, type DispatchCommit, type EffectContext } from "../src/effects/dispatch.ts";
import type { Path } from "../src/effects/paths.ts";
import { mount } from "../src/spa/mount.ts";
import { VIEWPORT } from "../apps/gallery/viewport.ts";
import { label, on, type Elem } from "../src/views/model.ts";
import type { HostDoc } from "../src/interop/domhost.ts";

const N: Path = [["keypath", "n"]];
const bump = ["update", N, (n: number) => n + 1] as const;

/** Queues animation frames; `pump` runs what is queued. */
function stubFrames(): { queued: (() => void)[]; pump(): void } {
  const queued: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => queued.push(cb));
  return { queued, pump: () => queued.splice(0).forEach((cb) => cb()) };
}

const muteTap = () => vi.spyOn(console, "log").mockImplementation(() => {});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("a dispatch after dispose changes nothing, publishes nothing and schedules no repaint", () => {
  const tap = muteTap();
  const frames = stubFrames();
  const app = makeApp({ view: () => null, state: { n: 0 }, profile: "membrane" });
  const commits: DispatchCommit[] = [];
  app.subscribe!((commit) => commits.push(commit));
  app.dispatch([bump]);
  frames.pump();
  app.dispose!();
  app.dispatch([bump]);
  app.dispatch(["lane", "pan", () => [1, 1]]);
  expect(app.getState()).toEqual({ n: 1 });
  expect(app.getLane()).toEqual({});
  expect(commits.map((c) => c.sequence)).toEqual([1]);
  expect(frames.queued).toHaveLength(0);
  expect(tap).toHaveBeenCalledWith("dispatch after dispose ignored: update");
});

it("a second dispose is a no-op", () => {
  muteTap();
  const app = makeApp({ view: () => null, state: { n: 0 }, profile: "membrane" });
  app.dispose!();
  expect(() => app.dispose!()).not.toThrow();
  app.dispatch([bump]);
  expect(app.getState()).toEqual({ n: 0 });
});

it("a repaint already scheduled never derives after dispose", () => {
  const frames = stubFrames();
  const view = vi.fn((): Elem => null);
  const app = makeApp({ view, state: { n: 0 } });
  app.dispatch([bump]);
  app.dispose!();
  frames.pump();
  expect(view).not.toHaveBeenCalled();
});

it("an effect's late reply is inert after dispose", () => {
  muteTap();
  let reply: EffectContext["later"] | undefined;
  const app = makeApp({
    view: () => null,
    state: { n: 0 },
    profile: "membrane",
    effects: { spawn: (ctx) => void (reply = ctx.later) },
  });
  app.dispatch(["spawn"]);
  app.dispose!();
  reply!([bump]);
  expect(app.getState()).toEqual({ n: 0 });
});

it("disposing mid-batch stops the batch, its commit and its repaint", () => {
  muteTap();
  const frames = stubFrames();
  const app = makeApp({ view: () => null, state: { n: 0 }, effects: { close: () => void app.dispose!() } });
  const commits: DispatchCommit[] = [];
  app.subscribe!((commit) => commits.push(commit));
  app.dispatch([bump, ["close"], bump]);
  expect(app.getState()).toEqual({ n: 0 });
  expect(commits).toEqual([]);
  expect(frames.queued).toHaveLength(0);
});

it("disposal drops the mount's pending coalesced draw and later draws", () => {
  muteTap();
  const frames = stubFrames();
  const { document: doc, MouseEvent } = globalThis as unknown as {
    document: HostDoc;
    MouseEvent: new (type: string, init: { clientX: number; clientY: number }) => unknown;
  };
  const container = doc.createElement("div");
  doc.body.appendChild(container);
  const app = makeApp({
    view: (state) => on("mouse-down", () => [bump], label(`count ${(state as { n: number }).n}`)),
    state: { n: 0 },
    profile: "membrane",
  });
  const mounted = mount(doc, container, () => app, { size: VIEWPORT });
  const draw = vi.spyOn(mounted.backend, "draw");
  // a routed click applies at once; its draw waits for the next frame
  mounted.surface.host.dispatchEvent(new MouseEvent("pointerdown", { clientX: 1, clientY: 0 }));
  expect(app.getState()).toEqual({ n: 1 });
  expect(draw).not.toHaveBeenCalled();
  app.dispose!();
  frames.pump();
  mounted.flush();
  app.dispatch([bump]);
  expect(draw).not.toHaveBeenCalled();
  expect(app.getState()).toEqual({ n: 1 });
  mounted.unmount();
});
