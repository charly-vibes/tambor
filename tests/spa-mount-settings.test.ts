// @vitest-environment jsdom
// Purpose: the context-owned settings of a mount (move-app-state-into-app
//   §3) — the label measure and the drawn scheme belong to the mount.
// Responsibilities: a mount's font metrics reach its app's derivations
//   and dispatches through the view context, never another app's, the
//   headless default stays the unit measure, cached renders are not
//   shared across measures, unmount releases the app, and two mounts
//   record their drawn schemes independently.
// Rationale: openspec/changes/move-app-state-into-app tasks 3.1 and 3.2;
//   view.model text_measure_injected. jsdom has no canvas 2D context, so
//   the pixel measure is stubbed at the document seam the mount reads.

import { afterEach, describe, expect, it } from "vitest";

import {
  CONTAINER_SIZE_KEY,
  makeApp,
  type App,
  type Effect,
  type ViewContext,
} from "../src/effects/dispatch.ts";
import { mount } from "../src/spa/mount.ts";
import { resolveAmbientTheme } from "../src/render/ambient-theme.ts";
import { MockResizeObserver, lastObserver, observers } from "./helpers/mock-ro.ts";
import { call, defineComponent, render } from "../src/model/component.ts";
import { bounds, button, label, type Elem } from "../src/views/model.ts";
import type { HostDoc, HostElement } from "../src/interop/domhost.ts";

const hostDoc = (): HostDoc => (globalThis as unknown as { document: HostDoc }).document;

/** A document whose canvas measures `charWidth` px per character. */
function pixelDoc(charWidth: number): HostDoc {
  const doc = hostDoc();
  const context = { font: "", measureText: (text: string) => ({ width: text.length * charWidth }) };
  const canvas = { getContext: () => context };
  return {
    createElement: (tag) =>
      tag === "canvas" ? (canvas as unknown as HostElement) : doc.createElement(tag),
    body: doc.body,
    getElementById: (id) => doc.getElementById(id),
  };
}

function mountIn(doc: HostDoc, app: App, size?: [number, number]) {
  const container = hostDoc().createElement("div");
  hostDoc().body.appendChild(container);
  return mount(doc, container, () => app,
    size === undefined ? { mode: "immediate" } : { mode: "immediate", size });
}

const word = defineComponent("word", ["props"], () => label("abcd"));
const wordWidth = (): number => bounds(render(call(word, {})) as Elem)[0];

afterEach(() => {
  resolveAmbientTheme(() => null);
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  observers.length = 0;
});

describe("label measure comes from the view context", () => {
  it("a mount measures its app's labels and buttons; headless apps keep the unit default", () => {
    const widths: number[][] = [];
    const view = (_state: unknown, context: ViewContext): Elem => {
      widths.push([context.measure!("abcd")[0], bounds(label("abcd"))[0], wordWidth()]);
      return [button("a fairly long caption")];
    };
    const mounted = mountIn(pixelDoc(10), makeApp({ view, state: {} }));
    expect(widths.at(-1)).toEqual([40, 40, 40]);
    /** the drawn button box is the mount's measure plus the 12px padding */
    const drawn = mounted.root.host as unknown as { querySelector(s: string): { style: { width: string } } };
    expect(drawn.querySelector("button").style.width).toBe("222px");
    // the same component, derived headlessly, is not served the pixel render
    makeApp({ view, state: {} }).view();
    expect(widths.at(-1)).toEqual([4, 4, 4]);
    mounted.unmount();
  });

  it("a button keeps the measure it was built under, outside the derivation", () => {
    const mounted = mountIn(pixelDoc(10), makeApp({ view: () => button("a fairly long caption"), state: {} }));
    expect(bounds(mounted.app.view())[0]).toBe(222);
    mounted.unmount();
  });

  it("two mounts with different fonts each derive their own metrics", () => {
    const view = (): Elem => [label(String(wordWidth()))];
    const narrow = mountIn(pixelDoc(5), makeApp({ view, state: {} }));
    const wide = mountIn(pixelDoc(10), makeApp({ view, state: {} }));
    expect([narrow.root.host.textContent, wide.root.host.textContent]).toEqual(["20", "40"]);
    expect(narrow.app.view()).toMatchObject([{ text: "20" }]);
    narrow.unmount();
    wide.unmount();
  });

  it("handlers of a mounted app's dispatch see its measure; unmount releases the app", () => {
    const seen: number[] = [];
    const handler = (state: unknown, _effects: readonly Effect[]): unknown => {
      seen.push(bounds(label("abcd"))[0]);
      return state;
    };
    const app = makeApp({ view: () => label("abcd"), state: {}, handler });
    const mounted = mountIn(pixelDoc(10), app);
    app.dispatch(["probe"]);
    mounted.unmount();
    app.dispatch(["probe"]);
    expect(seen).toEqual([40, 4]);
    expect(bounds(app.view())[0]).toBe(4);
  });
});

// The size option (consolidate-public-surface 2.2): explicit [w, h] pins
// a deterministic box; "container" (the default) observes the container
// with a ResizeObserver and falls back to the container's static box
// where no observer exists — the library injects no default viewport.
describe("mount size options", () => {
  it("an explicit [w, h] pins the backend container size and the surface box", () => {
    const mounted = mountIn(hostDoc(), makeApp({ view: () => label("hi"), state: {} }), [240, 180]);
    expect(mounted.backend.containerSize).toEqual([240, 180]);
    expect(mounted.surface.host.style.getPropertyValue("width")).toBe("240px");
    expect(mounted.surface.host.style.getPropertyValue("height")).toBe("180px");
    mounted.unmount();
  });

  it("the default size is 'container': the mount observes the host element", () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver;
    const app = makeApp({ view: () => label("hi"), state: {} });
    const container = hostDoc().createElement("div");
    hostDoc().body.appendChild(container);
    const mounted = mount(hostDoc(), container, () => app, { mode: "immediate" });
    const ro = lastObserver();
    expect(ro.observed).toContain(container);
    ro.fire([{ contentRect: { width: 640, height: 480 } }]);
    expect(mounted.backend.containerSize).toEqual([640, 480]);
    expect(mounted.surface.host.style.getPropertyValue("width")).toBe("640px");
    expect(mounted.surface.host.style.getPropertyValue("height")).toBe("480px");
    mounted.unmount();
    expect(ro.disconnected).toBe(true);
  });

  it("a box change re-derives the view at the new size (resize_redraws)", () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver;
    const container = hostDoc().createElement("div");
    hostDoc().body.appendChild(container);
    // the app reads the LIVE backend size through the docs-shell shape:
    // a backend record whose containerSize is a getter over the mount's
    // backend (filled after mount — the app exists first)
    const live: { backend: { containerSize: readonly [number, number] } | null } = { backend: null };
    const app = makeApp({
      view: (_s, context) => {
        // the mount injects the backend container size under the stretch key
        const size = context[CONTAINER_SIZE_KEY] as readonly [number, number] | undefined;
        return label(String(size?.[0] ?? -1));
      },
      state: {},
      backend: {
        get containerSize(): readonly [number, number] {
          return live.backend?.containerSize ?? [0, 0];
        },
      },
    });
    const mounted = mount(hostDoc(), container, () => app, { mode: "immediate" });
    live.backend = mounted.backend;
    lastObserver().fire([{ contentRect: { width: 611, height: 480 } }]);
    expect(mounted.root.host.textContent).toBe("611");
    mounted.unmount();
  });

  it("without a ResizeObserver the mount keeps the container's static box — no library default", () => {
    const app = makeApp({ view: () => label("hi"), state: {} });
    const mounted = mountIn(hostDoc(), app);
    // jsdom reports a degenerate 0x0 container box; the point is that the
    // mount does NOT substitute a library viewport (VIEWPORT stays a
    // gallery constant, never a library default).
    expect(mounted.backend.containerSize).toEqual([0, 0]);
    mounted.unmount();
  });
});

describe("each mount tracks the scheme it drew", () => {
  it("a flip seen by a later mount leaves the earlier mount's record alone", () => {
    const view = (): Elem => label("x");
    const light = mountIn(hostDoc(), makeApp({ view, state: {} }));
    resolveAmbientTheme(() => ({ matches: true }));
    const dark = mountIn(hostDoc(), makeApp({ view, state: {} }));
    expect([light.drawnSchemeIs("light"), light.drawnSchemeIs("dark")]).toEqual([true, false]);
    expect([dark.drawnSchemeIs("dark"), dark.drawnSchemeIs("light")]).toEqual([true, false]);
    light.unmount();
    dark.unmount();
  });
});
