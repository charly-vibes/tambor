/**
 * Purpose: contract tests of checking and carrying views.
 * Responsibilities: closures and its paths, the portable app option,
 *   toJson/fromJson, the lent measures, the allow lists and check(data).
 * Rationale: openspec/specs/event-model/spec.md "Views can be checked and
 *   carried". The test names are the scenario names the .espectacular
 *   contracts select.
 */

import { expect, it } from "vitest";

import { makeHeadlessApp } from "../src/app/app.ts";
import { makeApp } from "../src/effects/dispatch.ts";
import { mouseDown } from "../src/events/event.ts";
import { withLabelMeasure } from "../src/label.ts";
import { closures, fromJson, toJson, type ViewHost } from "../src/portable.ts";
import { defref, ref, refHost } from "../src/refs.ts";
import { bounds } from "../src/views/geometry.ts";
import { button, label, on, spacer, translate, withColor, type Elem } from "../src/views/model.ts";
import { noView, tag, tagWith } from "./helpers/refs.ts";

const wide = (text: string): readonly [number, number] => [text.length * 10, 20];
const host: ViewHost = { measure: wide };
const allowing: ViewHost = { measure: wide, allow: { refs: ["t/tag"], effects: ["set"] } };
const cyclic: Record<string, unknown> = {};
cyclic["self"] = cyclic;

it.each([
  ["a closure", on("mouse-down", tagWith("x"), spacer(1, 1)), ["/handler"]],
  ["a nested closure", [spacer(1, 1), translate(0, 0, button("b", tagWith("x")))], ["/1/drawable/onClick"]],
  ["a number", translate(Number.NaN, Infinity, null), ["/x", "/y"]],
  ["a Date in ref data", on("mouse-down", tag(new Date(0) as never)), ["/handler/with"]],
  ["undefined in data", on("mouse-down", [["set", ["a"], undefined]]), ["/handler/0/2"]],
  ["a bigint and a symbol", on("mouse-down", [["set", 1n, Symbol("s")]]), ["/handler/0/1", "/handler/0/2"]],
  ["a cycle", on("mouse-down", tag(cyclic as never)), ["/handler/with/self"]],
  ["a measure outside a label", on("mouse-down", tag({ measure: wide } as never)), ["/handler/with/measure"]],
  ["an escaped key", on("mouse-down", tag({ "a/b~": noView } as never)), ["/handler/with/a~1b~0"]],
  ["a bare function", noView, ["/"]],
])("every value JSON would change is named: %s", (_what, view, paths) => {
  expect(closures(view)).toEqual(paths);
});

it("every value JSON would change is named: none in a plain view", () => {
  const view = [label("a", wide), button("b", tag("x")), undefined, withColor([1, 0, 0], null)];
  expect(closures(view)).toEqual([]);
});

it("portable apps reject closures", () => {
  const view = () => [on("mouse-down", tagWith("x"), spacer(1, 1))];
  expect(() => makeApp({ view, portable: true }).view()).toThrow("/0/handler");
  expect(() => makeApp({ view }).view()).not.toThrow();
  const headless = makeHeadlessApp({ view, portable: true });
  expect(() => headless.send(mouseDown([0, 0]))).toThrow("/0/handler");
});

it("toJson refuses a view JSON would change", () => {
  expect(() => toJson(on("mouse-down", tagWith("x")))).toThrow("/handler");
  expect(toJson(undefined)).toBe("null");
});

it("a received view takes the host's measures", () => {
  const sent = toJson([label("ab", () => [1, 1]), translate(0, 30, button("cd"))]);
  const received = fromJson(sent, host);
  const local = withLabelMeasure(wide, () => [label("ab"), translate(0, 30, button("cd"))]);
  expect(bounds(received as Elem)).toEqual(bounds(local));
  expect(bounds((received as readonly ReturnType<typeof label>[])[0]!)).toEqual([20, 20]);
  expect(Object.isFrozen(received)).toBe(true);
});

it("data that looks like a label is left as data", () => {
  const sent = toJson(on("mouse-down", [["set", ["k"], { type: "label", text: "t" }]]));
  expect(closures(fromJson(sent, host))).toEqual([]);
});

it.each([
  ["a ref", on("mouse-down", ref("t/other")), "t/other"],
  ["a ref in an update", button("b", [["set", ["a"], ref("t/nested")]]), "t/nested"],
  ["a ref in a filter", on("mouse-down", [["set", [["filter", ref("t/pred")]], 1]]), "t/pred"],
  ["an effect of a handler list", on("mouse-down", [["wipe"]]), "wipe"],
  ["an effect of a button", button("b", [["delete", ["a"]]]), "delete"],
  ["a builtin hidden in ref data", on("mouse-down", tag({ effects: [["delete", ["a"]]] } as never)), "delete"],
  ["a handler list that is not effects", on("mouse-down", ["set"]), "not an effect"],
])("a received view cannot exceed its allow list: %s", (_what, view, refused) => {
  expect(() => fromJson(toJson(view), allowing)).toThrow(refused);
});

it("a received view cannot exceed its allow list: what is listed passes", () => {
  const view = on("mouse-down", [["set", ["a"], 1]], button("b", tag("x")));
  expect(toJson(fromJson(toJson(view), allowing))).toBe(toJson(view));
});

it("a ref checks the data it receives", () => {
  const even = defref("t/even", (n: number) => () => [["n", n]], (n) => Number(n) % 2 === 0);
  const checked: ViewHost = { measure: wide, refs: refHost(even.refs) };
  expect(() => fromJson(toJson(button("b", even(2))), checked)).not.toThrow();
  expect(() => fromJson(toJson(button("b", even(3))), checked)).toThrow("t/even");
});

it("a ref checks the data it receives: a handlers node lends it node.with", () => {
  const even = defref("t/even", (n: number) => () => [["n", n]], (n) => Number(n) % 2 === 0);
  const checked: ViewHost = { measure: wide, refs: refHost(even.refs), allow: { refs: ["t/even"], effects: [] } };
  const sent = (data: number, name: string) =>
    JSON.stringify({ type: "handlers", handlers: { "key-press": { ref: name } }, with: data, drawables: [] });
  expect(() => fromJson(sent(2, "t/even"), checked)).not.toThrow();
  expect(() => fromJson(sent(3, "t/even"), checked)).toThrow("t/even");
  expect(() => fromJson(sent(2, "t/other"), checked)).toThrow("t/other");
});
