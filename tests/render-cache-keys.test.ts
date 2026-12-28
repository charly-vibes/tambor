// Purpose: two different props never share one cached render.
// Responsibilities: the values JSON cannot tell apart (NaN, infinities,
//   negative zero) and the containers whose content Object.entries cannot
//   see (Map, Set).
// Rationale: component.model render_cached promises a cached render for an
//   EQUAL props map only.

import { expect, test } from "vitest";
import { call, defineComponent, render, type Props } from "../src/model/component.ts";

test("a BigInt prop renders, top-level or nested", () => {
  const Big = defineComponent("cache-key-bigint", [{ keys: ["n"] }], (p: Props) => {
    const n = p["n"];
    return label(typeof n === "bigint" ? `${n}` : `${(n as bigint[])[0]}`);
  });
  expect((render(call(Big, { n: 5n })) as Label).text).toBe("5");
  expect((render(call(Big, { n: [6n] })) as Label).text).toBe("6");
});
import { label, type Label } from "../src/views/nodes.ts";

test.each([
  ["NaN and null", NaN, null],
  ["Infinity and null", Infinity, null],
  ["-0 and 0", -0, 0],
  ["two Maps", new Map([["a", 1]]), new Map([["a", 2]])],
  ["two Sets", new Set([1]), new Set([2])],
])("%s render separately", (_name, a, b) => {
  const seen: unknown[] = [];
  const probe = defineComponent("cache-key-probe", [{ keys: ["v"] }], (props) => {
    seen.push(props["v"]);
    return label(`render ${seen.length}`);
  });
  const first = render(call(probe, { v: a })) as Label;
  const second = render(call(probe, { v: b })) as Label;
  expect([first.text, second.text]).toEqual(["render 1", "render 2"]);
});

/** component.model render_cached: the cache is per component identity, never per name. */
test("two same-named components render their own output", () => {
  const rowA = defineComponent("Row", [{ keys: ["v"] }], (p: Props) => label(`A:${String(p["v"])}`));
  const rowB = defineComponent("Row", [{ keys: ["v"] }], (p: Props) => label(`B:${String(p["v"])}`));
  expect((render(call(rowA, { v: 1 })) as Label).text).toBe("A:1");
  expect((render(call(rowB, { v: 1 })) as Label).text).toBe("B:1");
});

test("redefining one component keeps another's cached renders", () => {
  const body = (p: Props) => label(String(p["v"]));
  defineComponent("cache-key-a", [{ keys: ["v"] }], body);
  const b = defineComponent("cache-key-b", [{ keys: ["v"] }], body);
  const first = render(call(b, { v: 1 }));
  defineComponent("cache-key-a", [{ keys: ["v"] }], body);
  expect(render(call(b, { v: 1 }))).toBe(first);
});
