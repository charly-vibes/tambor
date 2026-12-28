/**
 * Purpose: contract tests of what a hostile or odd received view cannot do.
 * Responsibilities: non-string node types, effect lists nested in a
 *   start-scroll, empty handlers maps, node types that name Object
 *   prototype keys and unbounded image sizes.
 * Rationale: openspec/specs/event-model/spec.md "Views can be checked and
 *   carried". The test names are the scenario names the .espectacular
 *   contracts select.
 */

import { expect, it } from "vitest";

import { dispatch } from "../src/events/dispatch.ts";
import { keyPress, mouseDown } from "../src/events/event.ts";
import { fromJson, type ViewHost } from "../src/portable.ts";
import { ref, refHost, defref } from "../src/refs.ts";
import { slopDispatch } from "../src/ui/slop.ts";
import { bounds, children, isElem, makeNode, origin } from "../src/views/geometry.ts";
import { onShared, rectangle, type Elem } from "../src/views/model.ts";

const measure = (): readonly [number, number] => [10, 10];
const tag = defref("t/tag", () => () => [["set", ["a"], 1]]);
const allowing: ViewHost = { measure, refs: refHost(tag.refs), allow: { refs: ["t/tag"], effects: ["start-scroll", "set"] } };
const read = (view: unknown, host: ViewHost = allowing): unknown => fromJson(JSON.stringify(view), host);

it.each([
  ["a list", ["handlers"]],
  ["a number", 1],
  ["missing", undefined],
])("a received node is named by a string: %s", (_what, type) => {
  const view = { type, handlers: { "key-press": { ref: "t/tag" } }, with: [["wipe"]], drawables: [] };
  expect(() => read([view])).toThrow("node type");
});

it("a received node is named by a string: a handlers map must be an object", () => {
  expect(() => read({ type: "handlers", drawables: [] })).toThrow("handlers");
});

const scroll = (list: unknown): unknown => [["start-scroll", list]];

it.each([
  ["a handler list", { type: "handler", eventType: "mouse-down", handler: scroll([["app/wipe"]]), drawables: [] }],
  ["a button", { type: "button", text: "b", onClick: scroll([["app/wipe"]]) }],
  ["a nested start-scroll", { type: "bubble", bubble: scroll(scroll([["app/wipe"]])), drawables: [] }],
  ["ref data", { type: "handler", eventType: "mouse-down", handler: { ref: "t/tag", with: scroll([["app/wipe"]]) }, drawables: [] }],
])("a received effect list is admitted wherever it sits: %s", (_what, view) => {
  expect(() => read(view)).toThrow("app/wipe");
});

it("a received effect list is admitted wherever it sits: what is listed passes", () => {
  expect(() => read({ type: "button", text: "b", onClick: scroll([["set", ["a"], 1]]) })).not.toThrow();
});

const box = rectangle(100, 100);

it.each([
  ["a key", keyPress("a")],
  ["a pointer", mouseDown([1, 1])],
])("an empty handlers map forwards: %s", (_what, event) => {
  const inner = { type: "handler", eventType: event.type, handler: [["set", ["a"], 1]], drawables: [box] };
  const view = read({ type: "handlers", handlers: {}, with: null, drawables: [inner] }) as Elem;
  expect(dispatch(view, event)).toEqual([["set", ["a"], 1]]);
});

it("an empty handlers map forwards: a touch in the slop layer", () => {
  const view = onShared(null, {}, box);
  expect(slopDispatch(view, { ...mouseDown([1, 1]), pointerType: "touch" })).toEqual([]);
});

it("an empty handlers map forwards: a listed event still reaches its ref", () => {
  const view = onShared(null, { "key-press": ref("t/tag") }, box);
  expect(dispatch(view, keyPress("a"), "strict", refHost(tag.refs))).toEqual([["set", ["a"], 1]]);
});

it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
  "a type naming a prototype key is unknown: %s",
  (type) => {
    const view = read({ type, drawables: [box] }) as Elem;
    expect(() => dispatch(view, keyPress("a"))).toThrow(`unknown node type: ${type}`);
    expect(dispatch(view, keyPress("a"), "membrane")).toEqual([]);
    expect(isElem(view)).toBe(false);
    expect(bounds(view)).toEqual([100, 100]);
    expect(origin(view)).toEqual([0, 0]);
    expect(() => children(view)).toThrow("unreachable node type");
    expect(() => makeNode(view, [])).toThrow("unreachable node type");
  },
);

const sized = (type: string, width: unknown, height: unknown): string =>
  `[{"type":"${type}","width":${String(width)},"height":${String(height)}}]`;

it.each([
  ["image", 100000, 100000],
  ["canvas-layer", 4097, 4096],
  ["image", -1, 10],
  ["canvas-layer", 10, "1e999"],
  ["image", '"10"', 10],
  ["canvas-layer", "null", 10],
])("a received image is bounded: %s %s by %s", (type, width, height) => {
  expect(() => fromJson(sized(type, width, height), { measure })).toThrow(type);
});

it("a received image is bounded: the host sets maxPixels", () => {
  expect(() => fromJson(sized("image", 4096, 4096), { measure })).not.toThrow();
  expect(() => fromJson(sized("image", 11, 10), { measure, maxPixels: 100 })).toThrow("image");
  expect(() => fromJson(sized("canvas-layer", 10, 10), { measure, maxPixels: 100 })).not.toThrow();
});
