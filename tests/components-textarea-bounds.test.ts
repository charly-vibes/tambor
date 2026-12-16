// Purpose: executable contract tests for tambor-8xq7 — the textarea
//   frame wraps the TEXT box, so overlays never inflate the drawn root.
// Responsibilities: with a pixel label measure (8 px per character,
//   widest line wins, 16 px per line) assert bounds(textarea) equals
//   the text box plus border padding for a far-out cursor and a huge
//   selection, in both overlay geometries; assert the cell-geometry
//   body is unchanged (clamp no-op).
// Rationale: openspec/specs/components-textarea/spec.md is the design
//   authority; the label measure is process-global, so every test
//   resets it in afterEach to leave other files unaffected.

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { textarea, textareaBody, CURSOR_COLOR, SELECTION_HIGHLIGHT } from "../src/components/textarea/textarea.ts";
import { bounds, label, rectangle, translate, withColor, type Vec2 } from "../src/views/model.ts";
import { configureLabelMeasure, defaultMeasure } from "../src/views/nodes.ts";
import { harnessState, propsOf, TEXT_PATH } from "./helpers/textarea.ts";

const CHAR_W = 8;
const LINE_H = 16;

// Pixel label measure: widest line * 8 wide, 16 per line tall.
function pixelMeasure(text: string): Vec2 {
  const lines = text.split("\n");
  return [Math.max(...lines.map((l) => l.length)) * CHAR_W, lines.length * LINE_H];
}

// 50 lines of 60 characters: 3049 characters, widest line 480 px.
const LINES = 50;
const LINE_CHARS = 60;
const MULTILINE = Array.from({ length: LINES }, () => "x".repeat(LINE_CHARS)).join("\n");
const WIDEST = LINE_CHARS * CHAR_W;
const TEXT_H = LINES * LINE_H;

beforeEach(() => configureLabelMeasure(pixelMeasure));
afterEach(() => configureLabelMeasure(defaultMeasure));

const overlayVariants = [
  ["cell overlays", {}],
  ["measured overlays", { overlayMetrics: { measure: (t: string) => t.length * CHAR_W, lineHeight: LINE_H } }],
] as const;

describe.each(overlayVariants)("frame wraps the text box (%s)", (_name, overrides) => {
  it("a cursor at index 3000 does not widen the root", () => {
    const state = harnessState(MULTILINE, { cursor: 3000 }, TEXT_PATH);
    expect(MULTILINE.length).toBeGreaterThan(3000);
    expect(bounds(textarea(propsOf(state, overrides)))).toEqual([WIDEST + 10, TEXT_H + 4]);
  });

  it("a 2900-character selection does not widen the root", () => {
    const state = harnessState(MULTILINE, { cursor: 2950, "select-cursor": 50 }, TEXT_PATH);
    expect(bounds(textarea(propsOf(state, overrides)))).toEqual([WIDEST + 10, TEXT_H + 4]);
  });

  it("the width is independent of the cursor index", () => {
    const widths = [0, 100, 600, 3000, MULTILINE.length].map((cursor) =>
      bounds(textarea(propsOf(harnessState(MULTILINE, { cursor }, TEXT_PATH), overrides)))[0]);
    expect(new Set(widths)).toEqual(new Set([WIDEST + 10]));
  });
});

describe("cell geometry is unchanged", () => {
  it("the body is selection, label, cursor at index coordinates", () => {
    configureLabelMeasure(defaultMeasure);
    const state = harnessState("hello", { cursor: 4, "select-cursor": 1 }, TEXT_PATH);
    expect(textareaBody(propsOf(state))).toEqual([
      translate(1, 0, withColor(SELECTION_HIGHLIGHT, rectangle(3, 1))),
      label("hello"),
      translate(4, 0, withColor(CURSOR_COLOR, rectangle(1, 1))),
    ]);
  });

  it("a focused end-cursor frame is exactly the text box, no caret overhang", () => {
    configureLabelMeasure(defaultMeasure);
    const state = harnessState("hello", { cursor: 5 }, TEXT_PATH);
    const [w, h] = bounds(label("hello"));
    expect(bounds(textarea(propsOf(state)))).toEqual([w + 10, h + 4]);
  });
});
