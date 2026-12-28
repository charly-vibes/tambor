// Purpose: former module globals are scoped to their owner
//   (move-app-state-into-app task 3.3).
// Responsibilities: change collection belongs to one app's dispatch pass,
//   the dollar-name table to one ops app, and worker request ids to one
//   client.
// Rationale: openspec/changes/move-app-state-into-app design D3: two apps
//   or clients in one process must never observe each other.

import { afterEach, expect, it, vi } from "vitest";

import { makeApp, type DispatchCommit, type EffectContext } from "../src/effects/dispatch.ts";
import { rootRef } from "../src/effects/ref.ts";
import { makeOpsApp } from "../src/interop/app.ts";
import { makeWorkerEffectRunner } from "../src/components/worker_effect/client.ts";

afterEach(() => vi.restoreAllMocks());

it("another app's captured dispatch never annotates the dispatch in progress", () => {
  let foreign: EffectContext["later"] | undefined;
  const other = makeApp({
    view: () => null,
    state: {},
    effects: { capture: (ctx) => void (foreign = ctx.later) },
  });
  other.dispatch(["capture"]);
  const app = makeApp({ view: () => null, state: {} });
  const commits: DispatchCommit[] = [];
  app.subscribe!((commit) => commits.push(commit));
  const reachIntoOther = (): number => {
    foreign!([["set", [["keypath", "theirs"]], 1]]);
    return 1;
  };
  app.dispatch([["update", [["keypath", "mine"]], reachIntoOther]]);
  expect(commits[0]!.changes).toEqual({ kind: "known", paths: [["mine"]] });
  expect(other.getState()).toEqual({ theirs: 1 });
});

it("a dollar name bound in one ops app stays a plain symbol in another", () => {
  const first = makeOpsApp({});
  const second = makeOpsApp({});
  first.dollars.bindDollar("num", rootRef({ num: 1 }).get("num"));
  expect(first.dollars.dollar("num")).toMatchObject({ value: 1 });
  expect(second.dollars.dollar("num")).toBe("$num");
});

it("each worker client numbers its own requests", () => {
  const posted: { id: number }[] = [];
  class FakeWorker {
    onmessage = null;
    onerror = null;
    postMessage(message: { id: number }): void {
      posted.push(message);
    }
    terminate(): void {}
  }
  class FakeURL {}
  const client = () =>
    makeWorkerEffectRunner(
      FakeWorker as unknown as Parameters<typeof makeWorkerEffectRunner>[0],
      FakeURL as unknown as Parameters<typeof makeWorkerEffectRunner>[1],
      "./worker-effect.js",
    )!;
  const first = client();
  const second = client();
  void first.run("a", 1);
  void first.run("a", 2);
  void second.run("a", 3);
  expect(posted.map((m) => m.id)).toEqual([1, 2, 1]);
});
