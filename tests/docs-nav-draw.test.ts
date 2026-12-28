// @vitest-environment jsdom
/**
 * Purpose: docs navigation draw cost (tambor-3tq) — one navigation must cost ONE full doc-tree draw.
 * Responsibilities: mount the docs shell with a mocked ResizeObserver and stubbed rAF frames (so the routed request frame's draw tail stays pending and nothing paints behind the test's back), route a real pointer activation of a nav control, wait for the arrival, drain the pending tail with flush(), and pin that the whole navigation rebuilt the element tree exactly once.
 * Rationale: the wire draws per top-level dispatch (the async rerender path, tambor-a45), and a routed frame's pending tail rebuilds whenever the last commit's ChangeSet is unknown — the docs-focus → select-focus re-dispatch made every arrival commit unknown, so the tail rebuilt the identical tree (the second full doc-tree draw). The rebuild counter, not backend.draw call counts, is the pin: a skipped draw still calls draw() but rebuilds nothing. The docs entry import stays dynamic because the mock ResizeObserver must be installed before the module graph evaluates (the docs-boot precedent).
 */

import { describe, expect, it } from "vitest";
import { regenerateDocsContent } from "./helpers/docs-content.ts";
import { lastObserver, MockResizeObserver } from "./helpers/mock-ro.ts";
import { stubFrames, unstubFrames } from "./helpers/runtime-invalidation-rig.ts";
import { waitFor } from "./helpers/wait.ts";
import { phaseTimers } from "../src/events/phase-timers.ts";
import type { HostDoc } from "../src/interop/domhost.ts";
import type { DocsHandle } from "../apps/docs/main.ts";
import { generatedPages } from "../apps/docs/content/generated/registry.ts";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver =
  MockResizeObserver;
regenerateDocsContent();

/** The docs state slice this pin reads (mount state is typed unknown). */
interface NavState {
  page: string;
  body: string | null;
  focus: string | null;
}

/** Named cast: the app state is typed unknown at the App seam. */
function navState(state: unknown): NavState {
  return state as NavState;
}

/** The docs surface HTML, reached structurally (no DOM lib). */
function surfaceHtml(docs: DocsHandle): string {
  return (docs.surface.host as unknown as { innerHTML: string }).innerHTML;
}

/** The timer globals reached structurally (no node types in tsconfig). */
const timers = globalThis as unknown as {
  setTimeout: (f: () => void, ms: number) => unknown;
  MouseEvent: new (
    type: string,
    init: { clientX: number; clientY: number; bubbles: boolean },
  ) => unknown;
};

describe("docs navigation draw count (tambor-3tq)", () => {
  it("one navigation rebuilds the doc tree exactly once", async () => {
    stubFrames();
    try {
      const doc = (globalThis as { document?: unknown }).document;
      if (doc === undefined) throw new Error("no document in this environment");
      const host = doc as HostDoc;
      const container = host.createElement("div");
      host.body.appendChild(container);
      const { mountDocs } = await import("../apps/docs/main.ts");
      const docs: DocsHandle = mountDocs(host, container);
      lastObserver().fire([{ contentRect: { width: 900, height: 700 } }]);
      const chrome = await waitFor(
        () => surfaceHtml(docs).includes("<button"),
        5000,
      );
      expect(chrome, "boot drew the nav").toBeTruthy();
      docs.flush();
      const target = generatedPages.find(
        (p) => p.name !== navState(docs.app.getState()).page,
      );
      expect(target, "a second registry page exists").toBeTruthy();
      /**
       * The target's nav control: a real <button> whose label ends with the page title; its view-space centre comes from the drawn inline offsets (every drawn element is absolutely positioned at its translate offset, so the chain sum is the absolute view position; jsdom maps client coords 1:1 — the root rect is 0,0 and cellScale is 1).
       * The drawn element seam is reached structurally (no DOM lib): the inline offsets the painters wrote, read back off the host tree.
       */
      interface DrawnEl {
        readonly textContent?: string;
        readonly style: { readonly left?: string; readonly top?: string };
        readonly parentElement?: DrawnEl | null;
      }
      const host2 = container as unknown as {
        querySelectorAll: (selector: string) => Iterable<DrawnEl>;
      };
      const button = [...host2.querySelectorAll("button")].find((b) =>
        (b.textContent ?? "").endsWith(target!.title),
      );
      expect(button, "the target's nav control drew").toBeTruthy();
      let x = 0;
      let y = 0;
      for (let el: DrawnEl | null | undefined = button; el != null; el = el.parentElement) {
        x += Number.parseFloat(el.style.left ?? "") || 0;
        y += Number.parseFloat(el.style.top ?? "") || 0;
      }
      const clientX = x + 22;
      const clientY = y + 22;
      phaseTimers.enable();
      try {
        /** A routed pointerdown inside the nav control: the request frame's tail stays pending (stubbed frames), the arrival lands, then flush() drains the pending tail. */
        docs.surface.host.dispatchEvent(
          new timers.MouseEvent("pointerdown", { clientX, clientY, bubbles: true }),
        );
        const arrived = await waitFor(() => {
          const s = navState(docs.app.getState());
          return s.page === target!.name && s.body !== null;
        }, 5000);
        expect(arrived, "the right page loaded").toBeTruthy();
        expect(
          navState(docs.app.getState()).focus,
          "the arrival wrote the focus target",
        ).toBe(target!.name);
        docs.flush();
        expect(
          phaseTimers.counters().rebuild,
          "one full doc-tree draw per navigation",
        ).toBe(1);
      } finally {
        phaseTimers.disable();
      }
      docs.unmount();
    } finally {
      unstubFrames();
    }
  });
});
