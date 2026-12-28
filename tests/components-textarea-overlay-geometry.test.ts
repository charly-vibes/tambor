// Purpose: executable contract tests for tambor-av7k — measure-driven
//   textarea overlay geometry.
// Responsibilities: with overlayMetrics (8 per character, line pitch 16)
//   assert the cursor sits at x = measure(prefix of its line),
//   y = lineIndex * lineHeight, that a selection spanning N lines renders
//   exactly N one-unit-tall rects each covering its line's selected range,
//   and that overlays stay inside the label box.
// Rationale: openspec/specs/components-textarea/spec.md is the design
//   authority; labels capture the measure in scope at construction, so
//   bodies are built under one. Lines are '\n'-separated (soft wrap is
//   tambor-3i9).

import { describe, expect, it } from "vitest";

import { CURSOR_COLOR, SELECTION_HIGHLIGHT, textareaBody } from "../src/components/textarea/textarea.ts";
import type { Metrics } from "../src/components/textarea/buffer.ts";
import {
  children,
  isGroup,
  type Color,
  type Elem,
  type Rectangle,
  type TranslateNode,
  type Vec2,
} from "../src/views/model.ts";
import { withLabelMeasure } from "../src/label.ts";
import { harnessState, propsOf, TEXT_PATH } from "./helpers/textarea.ts";

const CHAR_W = 8;
const LINE_H = 16;
const METRICS: Metrics = { measure: (t) => t.length * CHAR_W, lineHeight: LINE_H };

function pixelMeasure(text: string): Vec2 {
  const lines = text.split("\n");
  return [Math.max(...lines.map((l) => l.length)) * CHAR_W, lines.length * LINE_H];
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function coloredDrawable(elem: TranslateNode, color: Color): Elem | null {
  const inner = elem.drawable;
  if (inner == null || isGroup(inner)) return null;
  if (inner.type !== "with-color" || JSON.stringify(inner.color) !== JSON.stringify(color)) return null;
  return inner;
}

function asRectangle(elem: Elem): Rectangle | null {
  if (elem == null || isGroup(elem) || elem.type !== "rectangle") return null;
  return elem;
}

function rectOf(elem: TranslateNode, color: Color): Rect[] {
  const colored = coloredDrawable(elem, color);
  if (colored == null) return [];
  const rect = asRectangle(children(colored)[0]);
  if (rect == null) return [];
  return [{ x: elem.x, y: elem.y, w: rect.width, h: rect.height }];
}

function rectsOf(elem: Elem, color: Color): Rect[] {
  if (elem == null) return [];
  if (isGroup(elem)) return elem.flatMap((e) => rectsOf(e, color));
  if (elem.type === "translate") return rectOf(elem, color);
  return children(elem).flatMap((e) => rectsOf(e, color));
}

// lines: [0,5) "hello", [6,13) "world!!", [14,16) "ab"
const TEXT = "hello\nworld!!\nab";
const BOX_W = 7 * CHAR_W;
const BOX_H = 3 * LINE_H;

function body(
  extra: Parameters<typeof harnessState>[1],
  metrics: Metrics = METRICS,
  text = TEXT,
  labelMeasure: (t: string) => Vec2 = pixelMeasure,
) {
  const props = propsOf(harnessState(text, extra, TEXT_PATH), { overlayMetrics: metrics });
  return withLabelMeasure(labelMeasure, () => textareaBody(props));
}

describe("cursor", () => {
  it.each([
    [0, 0, 0],
    [3, 24, 0],
    [5, 40, 0],
    [6, 0, 16],
    [9, 24, 16],
    [13, 56, 16],
    [14, 0, 32],
    [16, 16, 32],
  ])("index %i sits at x=%i y=%i", (cursor, x, y) => {
    expect(rectsOf(body({ cursor }), CURSOR_COLOR)).toEqual([{ x, y, w: 1, h: 1 }]);
  });

  it("uses the supplied measure, not the character count", () => {
    const wide: Metrics = { measure: (t) => t.length * 10, lineHeight: 20 };
    const doubled = (t: string): Vec2 => [pixelMeasure(t)[0] * 2, pixelMeasure(t)[1] * 2];
    expect(rectsOf(body({ cursor: 9 }, wide, TEXT, doubled), CURSOR_COLOR)).toEqual([{ x: 30, y: 20, w: 1, h: 1 }]);
  });

  it("is absent when unfocused", () => {
    const unfocused = textareaBody(propsOf(harnessState(TEXT, { cursor: 3 }), { overlayMetrics: METRICS }));
    expect(rectsOf(unfocused, CURSOR_COLOR)).toEqual([]);
  });
});

describe("selection", () => {
  const sel = (a: number, b: number) => rectsOf(body({ cursor: b, "select-cursor": a }), SELECTION_HIGHLIGHT);

  it("one line renders one rect over the selected pixel range", () => {
    expect(sel(1, 4)).toEqual([{ x: 8, y: 0, w: 24, h: 1 }]);
    expect(sel(8, 11)).toEqual([{ x: 16, y: 16, w: 24, h: 1 }]);
  });

  it("N lines render exactly N one-unit-tall rects", () => {
    expect(sel(3, 15)).toEqual([
      { x: 24, y: 0, w: 16, h: 1 },
      { x: 0, y: 16, w: 56, h: 1 },
      { x: 0, y: 32, w: 8, h: 1 },
    ]);
    expect(sel(8, 11)).toHaveLength(1);
    expect(sel(0, TEXT.length)).toHaveLength(3);
  });

  it("is direction independent", () => {
    expect(rectsOf(body({ cursor: 3, "select-cursor": 15 }), SELECTION_HIGHLIGHT)).toEqual(sel(3, 15));
  });

  it("a selection ending at a line start does not touch that line", () => {
    expect(sel(3, 14)).toHaveLength(2);
  });

  it("an empty line crossed by a selection emits no zero-width rect", () => {
    const rects = rectsOf(body({ cursor: 4, "select-cursor": 0 }, METRICS, "a\n\nb"), SELECTION_HIGHLIGHT);
    expect(rects).toHaveLength(2);
    for (const r of rects) expect(r.w).toBeGreaterThan(0);
  });
});

describe("overlays stay inside the label box", () => {
  it("clamps overlays of a pitch larger than the label's", () => {
    const tall: Metrics = { measure: (t) => t.length * 100, lineHeight: 100 };
    const view = body({ cursor: 16, "select-cursor": 0 }, tall);
    const rects = [...rectsOf(view, CURSOR_COLOR), ...rectsOf(view, SELECTION_HIGHLIGHT)];
    expect(rects.length).toBeGreaterThan(1);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(BOX_W + 1);
      expect(r.y).toBeLessThanOrEqual(BOX_H - 1);
    }
  });
});
