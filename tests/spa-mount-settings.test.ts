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

import { makeApp, type App, type Effect, type ViewContext } from "../src/effects/dispatch.ts";
import { mountDemo } from "../src/spa/mount.ts";
import { resolveAmbientTheme } from "../src/render/ambient-theme.ts";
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

function mount(doc: HostDoc, app: App) {
  const container = hostDoc().createElement("div");
  hostDoc().body.appendChild(container);
  return mountDemo(doc, container, () => app, { mode: "immediate" });
}

const word = defineComponent("word", ["props"], () => label("abcd"));
const wordWidth = (): number => bounds(render(call(word, {})) as Elem)[0];

afterEach(() => resolveAmbientTheme(() => null));

describe("label measure comes from the view context", () => {
  it("a mount measures its app's labels and buttons; headless apps keep the unit default", () => {
    const widths: number[][] = [];
    const view = (_state: unknown, context: ViewContext): Elem => {
      widths.push([context.measure!("abcd")[0], bounds(label("abcd"))[0], wordWidth()]);
      return [button("a fairly long caption")];
    };
    const mounted = mount(pixelDoc(10), makeApp({ view, state: {} }));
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
    const mounted = mount(pixelDoc(10), makeApp({ view: () => button("a fairly long caption"), state: {} }));
    expect(bounds(mounted.app.view())[0]).toBe(222);
    mounted.unmount();
  });

  it("two mounts with different fonts each derive their own metrics", () => {
    const view = (): Elem => [label(String(wordWidth()))];
    const narrow = mount(pixelDoc(5), makeApp({ view, state: {} }));
    const wide = mount(pixelDoc(10), makeApp({ view, state: {} }));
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
    const mounted = mount(pixelDoc(10), app);
    app.dispatch(["probe"]);
    mounted.unmount();
    app.dispatch(["probe"]);
    expect(seen).toEqual([40, 4]);
    expect(bounds(app.view())[0]).toBe(4);
  });
});

describe("each mount tracks the scheme it drew", () => {
  it("a flip seen by a later mount leaves the earlier mount's record alone", () => {
    const view = (): Elem => label("x");
    const light = mount(hostDoc(), makeApp({ view, state: {} }));
    resolveAmbientTheme(() => ({ matches: true }));
    const dark = mount(hostDoc(), makeApp({ view, state: {} }));
    expect([light.drawnSchemeIs("light"), light.drawnSchemeIs("dark")]).toEqual([true, false]);
    expect([dark.drawnSchemeIs("dark"), dark.drawnSchemeIs("light")]).toEqual([true, false]);
    light.unmount();
    dark.unmount();
  });
});
