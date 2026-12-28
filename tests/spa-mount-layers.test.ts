// @vitest-environment jsdom
/**
 * Purpose: named canvas layers in an SPA mount.
 * Responsibilities: the mount draws a named layer with its `layers` host,
 *   redraws it after the data behind its id changes, also where the view
 *   hands the backend the very same node, and does not rasterize
 *   unchanged data again.
 * Rationale: openspec/specs/components-canvas_layer/spec.md "A canvas
 *   layer can be described as data".
 */

import { expect, it } from "vitest";

import { canvasLayer, layerHost } from "../src/components/canvas_layer/index.ts";
import { makeApp } from "../src/effects/dispatch.ts";
import type { HostDoc } from "../src/interop/domhost.ts";
import { mount } from "../src/spa/mount.ts";
import { VIEWPORT } from "../apps/gallery/viewport.ts";
import { label, rectangle, translate, type Elem } from "../src/views/model.ts";

interface State {
  readonly series: { readonly x: number };
  readonly n: number;
}

/** where the layer's node sits decides what the DOM backend may reuse */
const SHAPES: readonly (readonly [string, (node: Elem) => (n: number) => Elem])[] = [
  ["as the whole view", (node) => () => node],
  ["beside a changing label", (node) => (n) => [node, label(`${n}`)]],
  [
    "inside an unchanged group",
    (node) => {
      const group: Elem = [translate(1, 1, node)];
      return (n) => [group, label(`${n}`)];
    },
  ],
];

it.each(SHAPES)("a mounted layer follows its data, placed %s", (_where, shape) => {
  let draws = 0;
  const chart = canvasLayer({
    name: "chart",
    width: 10,
    height: 10,
    draw: (data) => {
      draws++;
      return translate((data as State["series"]).x, 0, rectangle(2, 2));
    },
  });
  const view = shape(chart("series"));
  const app = makeApp({ state: { series: { x: 0 }, n: 0 } as State, view: (s) => view(s.n) });
  const doc = (globalThis as unknown as { document: HostDoc }).document;
  const container = doc.createElement("div");
  doc.body.appendChild(container);
  mount(doc, container, () => app, {
    mode: "immediate",
    size: VIEWPORT,
    layers: layerHost([chart], () => app.getState().series),
  });
  /** jsdom's element, reached structurally (no lib.dom in tsconfig) */
  const page = container as unknown as { querySelector(s: string): { getAttribute(n: string): string | null } };
  const src = () => page.querySelector("img").getAttribute("src");

  const first = src();
  expect(first).toContain("data:image/png");
  app.dispatch(["set", [["keypath", "n"]], 1]);
  expect(src()).toBe(first);
  expect(draws).toBe(1);
  app.dispatch(["set", [["keypath", "series"]], { x: 5 }]);
  expect(src()).not.toBe(first);
  expect(draws).toBe(2);
});
