// @vitest-environment jsdom
// Purpose: the reuse-paint-context pins (fix-reuse-paint-context §1) —
//   per-child identity reuse must additionally match the inherited
//   paint context (ink, stroke ink, with-style mode, stroke width).
// Responsibilities: pin a colour change under a stable child repaints
//   the new colour (was: the stale red ink survived the splice); the
//   same for with-style and with-stroke-width; unchanged context still
//   reuses with identical element references (regression guard); a
//   keyed move under a changed context rebuilds every row in the new
//   colour with no orphans; a keyed move under an unchanged context
//   still splices (regression guard).
// Rationale: openspec/changes/fix-reuse-paint-context/specs/app-
//   runtime-invalidation/spec.md is the contract authority (its
//   scenario headings are mirrored in .espectacular/). The observable
//   is the mounted rig (tests/helpers/runtime-invalidation-rig.ts):
//   identity reuse is element-reference equality through the real-DOM
//   host, and the paint is the span colour / border / stroke-width
//   attribute the painters emit. Static test titles only (the
//   testaruda store drifts on dynamic titles).
import { describe, expect, it, vi } from "vitest";

import { makeApp, type App } from "../src/effects/dispatch.ts";
import {
  keyed,
  label,
  path,
  rectangle,
  withColor,
  withStyle,
  withStrokeWidth,
  type Color,
  type Elem,
  type Style,
} from "../src/views/model.ts";
import type { HostElement } from "../src/interop/domhost.ts";
import { mounted } from "./helpers/runtime-invalidation-rig.ts";

// jsdom DOES ship an async rAF (pretendToBeVisual), so every test
// stubs rAF explicitly and pumps the queue exactly once per dispatch —
// the mount's coalescer paints the hinted wire draw on the frame (the
// M1 render tests' protocol).
function stubFrames(): (() => void)[] {
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: () => void): number => {
    frames.push(cb);
    return frames.length;
  });
  return frames;
}

const RED: Color = [1, 0, 0];
const BLUE: Color = [0, 0, 1];
// jsdom normalizes the computed color literals (alpha 1 drops to rgb)
const RED_INK = "rgb(255, 0, 0)";
const BLUE_INK = "rgb(0, 0, 255)";

// The identity-stable child: fresh wrappers per derive, same Elem.
const A = label("alpha");

type ColorState = { color: Color };

const colorApp = (view: (s: ColorState) => Elem, color: Color): App =>
  makeApp({ view, state: { color } });

// The HostElement reads narrow once here (the rig's structural type
// stays DOM-free) — the same local-narrowing pattern the keyed render
// tests pin with parentOf.
const elStyle = (el: HostElement): Record<string, string | undefined> =>
  (el as unknown as { style: Record<string, string | undefined> }).style;

const attr = (el: HostElement, name: string): string | null =>
  (el as unknown as { getAttribute(n: string): string | null }).getAttribute(
    name,
  );

const spansOf = (host: HostElement): HostElement[] =>
  Array.from(host.querySelectorAll("span"));

describe("reuse-paint-context (fix-reuse-paint-context §1)", () => {
  it("colour change under a stable child", () => {
    const frames = stubFrames();
    try {
      const app = colorApp((s) => withColor(s.color, [A]), RED);
      const { spa } = mounted(app);
      expect(elStyle(spansOf(spa.root.host)[0]!)["color"]).toBe(RED_INK);

      app.dispatch(["update", [["keypath", "color"]], () => BLUE]);
      frames.splice(0).forEach((fire) => fire());

      expect(elStyle(spansOf(spa.root.host)[0]!)["color"]).toBe(BLUE_INK);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("style or stroke width change under a stable child", () => {
    const frames = stubFrames();
    try {
      // with-style: the stable rectangle flips fill → stroke
      const shape = rectangle(40, 20);
      const styled = makeApp({
        view: (s: { style: Style }) => withStyle(s.style, withColor(BLUE, [shape])),
        state: { style: "fill" as Style },
      });
      const { spa } = mounted(styled);
      const boxOf = (host: HostElement): HostElement =>
        Array.from(host.querySelectorAll("div")).find(
          (d) => elStyle(d)["width"] === "40px",
        )!;
      expect(elStyle(boxOf(spa.root.host))["background"]).toBeTruthy();

      styled.dispatch(["update", [["keypath", "style"]], () => "stroke"]);
      frames.splice(0).forEach((fire) => fire());

      const stroked = elStyle(boxOf(spa.root.host));
      expect(stroked["background"]).toBeFalsy();
      expect(stroked["border"]).toContain("solid");

      // with-stroke-width: the stable path follows the new width
      const line = path([0, 0], [10, 10]);
      const widened = makeApp({
        view: (s: { width: number }) => withStrokeWidth(s.width, withColor(BLUE, [line])),
        state: { width: 1 },
      });
      const mounted2 = mounted(widened);
      const pathEl = (): HostElement =>
        mounted2.spa.root.host.querySelectorAll("path")[0]!;
      expect(attr(pathEl(), "stroke-width")).toBe("1");

      widened.dispatch(["update", [["keypath", "width"]], () => 4]);
      frames.splice(0).forEach((fire) => fire());

      expect(attr(pathEl(), "stroke-width")).toBe("4");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("unchanged context still reuses", () => {
    const frames = stubFrames();
    try {
      const app = colorApp((s) => withColor(s.color, [A]), RED);
      const { spa } = mounted(app);
      const before = spansOf(spa.root.host)[0]!;
      expect(elStyle(before)["color"]).toBe(RED_INK);

      // the context is unchanged: a known frame that rebuilds (a fresh
      // wrapper) must still splice the stable child
      app.dispatch(["update", [["keypath", "color"]], (c: unknown) => c]);
      frames.splice(0).forEach((fire) => fire());

      const after = spansOf(spa.root.host)[0]!;
      expect(after).toBe(before);
      expect(elStyle(after)["color"]).toBe(RED_INK);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keyed move under a changed context", () => {
    const frames = stubFrames();
    try {
      const rows = new Map<string, Elem>();
      const rowOf = (id: string): Elem => {
        let row = rows.get(id);
        if (row === undefined) {
          row = label(id);
          rows.set(id, row);
        }
        return row;
      };
      const app = makeApp({
        view: (s: { color: Color; ids: readonly string[] }) =>
          withColor(s.color, s.ids.map((id) => keyed(id, rowOf(id)))),
        state: { color: RED, ids: ["k1", "k2", "k3"] },
      });
      const { spa } = mounted(app);
      const spans = (): HostElement[] => spansOf(spa.root.host);
      expect(spans().map((el) => el.textContent)).toEqual(["k1", "k2", "k3"]);

      app.dispatch([
        ["update", [["keypath", "ids"]], () => ["k3", "k1", "k2"] as readonly string[]],
        ["update", [["keypath", "color"]], () => BLUE],
      ]);
      frames.splice(0).forEach((fire) => fire());

      const after = spans();
      // every row paints blue in view order…
      expect(after.map((el) => el.textContent)).toEqual(["k3", "k1", "k2"]);
      expect(after.map((el) => elStyle(el)["color"])).toEqual([
        BLUE_INK,
        BLUE_INK,
        BLUE_INK,
      ]);
      // …and no orphaned red element remains in the container
      expect(after.length).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keyed move under an unchanged context still splices", () => {
    const frames = stubFrames();
    try {
      const rows = new Map<string, Elem>();
      const rowOf = (id: string): Elem => {
        let row = rows.get(id);
        if (row === undefined) {
          row = label(id);
          rows.set(id, row);
        }
        return row;
      };
      const app = makeApp({
        view: (s: { color: Color; ids: readonly string[] }) =>
          withColor(s.color, s.ids.map((id) => keyed(id, rowOf(id)))),
        state: { color: RED, ids: ["k1", "k2", "k3"] },
      });
      const { spa } = mounted(app);
      const spans = (): HostElement[] => spansOf(spa.root.host);
      const before = spans();

      app.dispatch([
        "update",
        [["keypath", "ids"]],
        () => ["k3", "k1", "k2"] as readonly string[],
      ]);
      frames.splice(0).forEach((fire) => fire());

      const after = spans();
      expect(after.map((el) => el.textContent)).toEqual(["k3", "k1", "k2"]);
      expect(after[0]).toBe(before[2]);
      expect(after[1]).toBe(before[0]);
      expect(after[2]).toBe(before[1]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
