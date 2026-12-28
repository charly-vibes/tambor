/**
 * @vitest-environment jsdom
 *
 * Purpose: the DOM backend's data-id anchor tests (backend.render
 *   keyed_anchor) — keyed wrappers anchor their built element with the
 *   declared key, so the drawn tree carries the app's identity for
 *   focus restoration and hosts/tests locate nodes by anchor.
 * Responsibilities: pin that every keyed row's built element carries its
 *   key as the data-id attribute, that a keyed splice moves the anchors
 *   with the anchored elements (not fresh builds), and that the anchor
 *   write is idempotent across frames.
 * Rationale: openspec/specs/backend-render/spec.md is the design
 *   authority; the mounted rig (tests/helpers/runtime-invalidation-rig.ts)
 *   is the reuse observable M1 established. jsdom DOES ship an async rAF
 *   (pretendToBeVisual), so the test stubs rAF and pumps the queue once
 *   per dispatch (the mount's coalescer paints the hinted wire draw on
 *   the frame). Static test titles only (the testaruda store drifts on
 *   dynamic titles).
 */
import { expect, it, vi } from "vitest";

import { makeApp } from "../src/effects/dispatch.ts";
import { keyed, label, type Elem } from "../src/views/model.ts";
import type { HostElement } from "../src/interop/domhost.ts";
import { mounted } from "./helpers/runtime-invalidation-rig.ts";

/** jsdom rAF, stubbed and pumped exactly once per dispatch (the M1
 * render tests' protocol). Plain save/replace; the caller unstubs. */
function stubFrames(): (() => void)[] {
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void): number => {
    frames.push(cb);
    return frames.length;
  });
  return frames;
}

/** A memo-stable row: the keyed wrapper is fresh per derive, the inner
 * label Elem is identity-stable per row id (the memo boundary M1 pins). */
interface Msg {
  readonly id: string;
  readonly text: string;
}

const rowCache = new Map<string, Elem>();
const rowOf = (m: Msg): Elem => {
  let row = rowCache.get(m.id);
  if (row === undefined) {
    row = label(`${m.id} — ${m.text}`);
    rowCache.set(m.id, row);
  }
  return row;
};

const keyedView = (state: unknown): Elem =>
  (state as { msgs: readonly Msg[] }).msgs.map((m) => keyed(m.id, rowOf(m)));

const appOf = (msgs: readonly Msg[]) =>
  makeApp({ view: keyedView, state: { msgs } });

/** The structural HostElement type carries no attribute reader (the
 * repo tsconfig has no DOM lib); the rig mounts real jsdom hosts, so
 * the reader narrows at this one boundary. */
const attrOf = (el: HostElement, name: string): string | null => {
  const reader = (el as unknown as { getAttribute?: (name: string) => string | null })
    .getAttribute;
  return reader?.call(el, name) ?? null;
};

const anchorsOf = (host: HostElement): HostElement[] =>
  Array.from(host.querySelectorAll("[data-id]"));

const abc: readonly Msg[] = [
  { id: "a", text: "alpha" },
  { id: "b", text: "beta" },
  { id: "c", text: "gamma" },
];

/**
 * p_keyed_anchor — derives_from: backend.render.keyed_anchor
 * generator: the abc keyed rows, mounted and then reordered
 * predicate: every keyed row's built element carries its declared key
 *   as the data-id attribute, and a keyed splice moves the anchors with
 *   the rows they anchor
 */
it("p_keyed_anchor: the drawn tree carries the declared key as a data-id anchor", () => {
  const frames = stubFrames();
  try {
    const app = appOf(abc);
    const { spa } = mounted(app);
    const anchored = anchorsOf(spa.root.host);
    expect(anchored.map((el) => attrOf(el, "data-id"))).toEqual([
      "a",
      "b",
      "c",
    ]);

    app.dispatch([
      "update",
      [["keypath", "msgs"]],
      (msgs: unknown) => [...(msgs as Msg[])].reverse(),
    ]);
    frames.splice(0).forEach((fire) => fire());

    const after = anchorsOf(spa.root.host);
    expect(after.map((el) => attrOf(el, "data-id"))).toEqual([
      "c",
      "b",
      "a",
    ]);
    /** the anchors ride the spliced elements, not fresh builds */
    expect(after[0]).toBe(anchored[2]);
  } finally {
    vi.unstubAllGlobals();
  }
});
