// @vitest-environment jsdom
// Purpose: two apps mounted on one page share no state
//   (move-app-state-into-app task 7.1).
// Responsibilities: effect maps, cached renders of same-named components
//   and focus each stay with their own app.
// Rationale: openspec/changes/move-app-state-into-app design D1, D2, D5.

import { expect, it, vi } from "vitest";

import { makeApp, type App } from "../src/effects/dispatch.ts";
import { select } from "../src/effects/paths.ts";
import { FOCUS_PATH } from "../src/app/top.ts";
import { call, defineComponent, render } from "../src/model/component.ts";
import { mount, type SpaHandle } from "../src/spa/mount.ts";
import { VIEWPORT } from "../apps/gallery/viewport.ts";
import { label, type Elem } from "../src/views/model.ts";
import type { HostDoc } from "../src/interop/domhost.ts";

const N: readonly unknown[] = [["keypath", "n"]];

function appNamed(name: string, step: number): App {
  const row = defineComponent("Row", [{ keys: ["n"] }], (p) => label(`${name}:${String(p["n"])}`));
  return makeApp({
    view: (state) => render(call(row, { n: (state as { n: number }).n })) as Elem,
    state: { n: 0 },
    effects: { bump: () => [["update", N, (n: number) => n + step]] },
  });
}

it("two apps on one page keep effects, renders and focus apart", () => {
  const tap = vi.spyOn(console, "log").mockImplementation(() => {});
  const doc = (globalThis as unknown as { document: HostDoc }).document;
  const mountNamed = (name: string, step: number): SpaHandle => {
    const container = doc.createElement("div");
    doc.body.appendChild(container);
    return mount(doc, container, () => appNamed(name, step), { size: VIEWPORT });
  };
  const first = mountNamed("first", 1);
  const second = mountNamed("second", 10);
  const text = (handle: SpaHandle): string | null =>
    (handle.root as unknown as { textContent: string | null }).textContent;
  const active = (): unknown => (doc as unknown as { activeElement?: unknown }).activeElement;

  first.app.dispatch(["bump"]);
  second.app.dispatch(["bump"]);
  first.flush();
  second.flush();
  expect([text(first), text(second)]).toEqual(["first:1", "second:10"]);

  first.app.dispatch(["request-focus", N]);
  expect(active()).toBe(first.surface.host);
  expect(select(second.app.getState(), FOCUS_PATH)).toBeUndefined();

  first.unmount();
  second.unmount();
  tap.mockRestore();
});
