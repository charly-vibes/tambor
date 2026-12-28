/**
 * Purpose: the shipped examples' textarea hit-testing (tambor-uro) —
 *   every demo textarea resolves a click through data, not closures.
 * Responsibilities: the shared backend indexForPosition placing
 *   multi-line text on the clicked line (line from y via the measure's
 *   line box, column from x via the measure), each view's
 *   textarea-subtree portability, and click placement through the real
 *   views (the extended editor demo on lower lines, empty lines and
 *   past line end; membrane textareas by x).
 * Rationale: the demos carried `indexForPosition: () => 0` (and the
 *   editor a measure closure), so every click landed at the text start
 *   and toJson/assertPortable refused the views. The textarea component
 *   injects the hit-test as a prop when given one and falls back to the
 *   shared backend service — a closure prop would keep the views
 *   JSON-unpreservable, so the fix is the backend default gaining
 *   multi-line awareness (the component default passes y) plus
 *   data-only props at the call sites.
 */

import { expect, it } from "vitest";

import { closures, toJson } from "../src/portable.ts";
import { withLabelMeasure } from "../src/label.ts";
import { dispatch } from "../src/events/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { indexForPosition } from "../src/render/backend.ts";
import { textareaRefs } from "../src/components/textarea/textarea.ts";
import { focusEffects } from "../src/spa/focus.ts";
import { refHost } from "../src/refs.ts";
import type { App } from "../src/effects/dispatch.ts";
import type { Elem, Vec2 } from "../src/views/model.ts";

import { createEditorApp } from "../apps/examples/editor.ts";
import { logoView, logoState, SRC_PATH } from "../apps/examples/logo/logo.ts";
import { notebookView } from "../apps/examples/notebook/notebook-view.ts";
import { notebookState } from "../apps/examples/notebook/notebook-state.ts";
import { form200State, form200View } from "../apps/bench/scenes/form-200.ts";

/** One cell per character on a 16px line box: the DOM label measure's shape. */
const CELL16 = (text: string): Vec2 => [text.length, text.split("\n").length * 16];

it("indexForPosition places on the clicked line", () => {
  const text = "ab\ncd\n";
  /** Line starts: 0, 3, 6. */
  expect(indexForPosition(CELL16, null, text, 1, 0)).toBe(1);
  expect(indexForPosition(CELL16, null, text, 1, 16)).toBe(4);
  expect(indexForPosition(CELL16, null, text, 0, 32)).toBe(6);
});

it("indexForPosition clamps past end-of-line, on empty lines and past the last line", () => {
  const text = "ab\ncd\n";
  /** Past the end of line 0: the line's content end, before the newline. */
  expect(indexForPosition(CELL16, null, text, 99, 0)).toBe(2);
  expect(indexForPosition(CELL16, null, text, 99, 16)).toBe(5);
  /** The last line is empty: any x lands at its start. */
  expect(indexForPosition(CELL16, null, text, 99, 32)).toBe(6);
  expect(indexForPosition(CELL16, null, text, 0, 999)).toBe(6);
  expect(indexForPosition(CELL16, null, text, 1, -40)).toBe(1);
});

it("indexForPosition keeps the single-line contract when y is omitted", () => {
  /**
   * No y: the walk crosses the whole text as one line (a caller that
   * has no click row keeps the single-line walk).
   */
  expect(indexForPosition(CELL16, null, "ab\ncd", 3)).toBe(3);
  /** A measure without a usable line box ignores y too. */
  const flat = (text: string): Vec2 => [text.length, 0];
  expect(indexForPosition(flat, null, "ab\ncd", 3, 16)).toBe(3);
});

/**
 * The four views' textarea subtrees carry data only: closures() reports
 * a handlers node's ref data under its `with` key, and the demos'
 * buttons carry their effect vectors as data, so nothing else reports.
 */
function textareaClosurePaths(view: Elem): string[] {
  return closures(view).filter((p) => p.includes("/with/"));
}

it("the editor demo view is portable", () => {
  const app: App = createEditorApp();
  expect(textareaClosurePaths(app.view())).toEqual([]);
  expect(() => toJson(app.view())).not.toThrow();
});

it("the logo demo view carries no closures of its own", () => {
  expect(textareaClosurePaths(logoView(logoState(), {}))).toEqual([]);
});

it("the notebook demo view carries no closures of its own", () => {
  expect(textareaClosurePaths(notebookView(notebookState(), {}))).toEqual([]);
});

it("the form-200 bench view is portable", () => {
  const view = form200View(form200State(), {});
  expect(textareaClosurePaths(view)).toEqual([]);
  expect(() => toJson(view)).not.toThrow();
});

/**
 * The cursor index a pointer down into `view` places: the membrane
 * pointer-down intents carry it as the value of the `cursor` set
 * against the textarea's extra path. The demos' wires apply those sets
 * (the ops seam among them), so asserting the placed value keeps the
 * test independent of the applier.
 */
function placedCursor(view: Elem, pos: Vec2): number {
  const host = refHost(textareaRefs);
  const intents = dispatch(view, mouseDown(pos), "strict", host);
  const set = intents.find((i) => {
    if (i[0] !== "set") return false;
    const last = (i[1] as readonly unknown[]).at(-1);
    return last === "cursor" || (Array.isArray(last) && last[1] === "cursor");
  });
  expect(set, "the pointer down places the cursor").toBeDefined();
  return set![2] as number;
}

/**
 * The cursor a pointer down into the editor demo leaves in app state.
 * The demo mounts the extended profile: the bordered frame's content
 * starts at [5, 2] and the line pitch is the 16px the view declares.
 * SEED line 0 is "# slide deck" (12 chars), line 1 is empty, line 2
 * ("- café — édité", 14 chars) starts at 14. The clicks run under the
 * DOM label measure's shape — the headless unit measure draws a
 * one-unit-tall box no lower line fits in.
 */
function editorCursor(app: App, pos: Vec2): number {
  const intents = withLabelMeasure(CELL16, () =>
    dispatch(app.view(), mouseDown(pos), "strict", app.refs));
  withLabelMeasure(CELL16, () => app.dispatch(intents));
  const state = app.getState() as { "textarea-state": { cursor: number } };
  return state["textarea-state"].cursor;
}

it("the editor demo places the cursor on the clicked line", () => {
  const app = createEditorApp();
  app.install!(focusEffects({ focus: () => {} }));
  /** 3 cells into line 2: 14 (line start) + 3. */
  expect(editorCursor(app, [8, 40])).toBe(17);
});

it("the editor demo places the cursor on an empty line and past a line's end", () => {
  const app = createEditorApp();
  app.install!(focusEffects({ focus: () => {} }));
  /** Line 1 is empty: any x lands at its start (12 content chars + the break). */
  expect(editorCursor(app, [10, 20])).toBe(13);
  /** Past the end of line 2 (25 cells in, inside the frame): 14 + 14. */
  expect(editorCursor(app, [30, 40])).toBe(28);
});

/**
 * The membrane form field: placement by x through the component
 * default (the stub answered 0 for every click). The row translates
 * the textarea to the label's right edge (7 for "field 0") + 10, and
 * the frame pads 5 — clicking 2 cells into "hello" at [24, 3].
 */
it("the form-200 field places the cursor by x", () => {
  const view = form200View({ fields: [{ text: "hello" }] }, {});
  expect(placedCursor(view, [24, 3])).toBe(2);
  /** Past the end of the field's text (inside the frame): its end. */
  expect(placedCursor(view, [30, 3])).toBe(5);
});

/** Whether the node is the handlers node of the logo-src textarea. */
function isLogoTextarea(node: Record<string, unknown>): boolean {
  if (node["type"] !== "handlers") return false;
  const withData = node["with"] as { extraPath: readonly unknown[] };
  return withData.extraPath.includes("logo-src");
}

/**
 * The logo demo's corpus textarea: the demo view's handlers node whose
 * extra path addresses the logo-src scratch (its absolute position in
 * the demo layout would make clicks brittle). Layouts are arrays;
 * nodes nest under `drawable`/`drawables`.
 */
/** One walked node: a match, or its children queued for the walk. */
function stepTextarea(open: unknown[], cur: unknown): Elem | null {
  if (Array.isArray(cur)) {
    open.push(...cur);
    return null;
  }
  const node = cur as Record<string, unknown>;
  if (isLogoTextarea(node)) return cur as Elem;
  open.push(node["drawable"], node["drawables"]);
  return null;
}

function logoTextarea(view: unknown): Elem | null {
  const open: unknown[] = [view];
  while (open.length > 0) {
    const cur = open.pop();
    if (cur === null || typeof cur !== "object") continue;
    const found = stepTextarea(open, cur);
    if (found !== null) return found;
  }
  return null;
}

/**
 * The logo demo textarea's placement through the component default,
 * which passes y: the headless unit measure gives a one-cell line box,
 * so the frame's 2px pad puts local y=0 on line 0 and y=1 on line 1 —
 * [8, 2] lands 3 cells into "to spiral :n", [8, 3] 3 cells into the
 * next line.
 */
it("the logo demo textarea places the cursor by x and line", () => {
  const view = logoView(logoState(), { focus: SRC_PATH });
  const ta = logoTextarea(view);
  expect(ta).not.toBeNull();
  expect(placedCursor(ta as Elem, [8, 2])).toBe(3);
  /** Line 1 " fd :n rt 91" starts at 13; 3 cells in: 16. */
  expect(placedCursor(ta as Elem, [8, 3])).toBe(16);
});
