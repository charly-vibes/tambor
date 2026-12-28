/**
 * Purpose: the portability contract of the basic components (counter,
 *   checkbox, hover button, dropdown, slider).
 * Responsibilities: a rendered view holds no function but label
 *   measures, and random events reach the same states whether or not the
 *   view went through JSON first.
 * Rationale: openspec/changes/portable-handlers "Shipped components are
 *   portable".
 */

import { expect, it } from "vitest";
import fc from "fast-check";

import { makeHeadlessApp, type HeadlessAppOptions } from "../src/app/app.ts";
import { checkbox, button, hoverEffects, hoverRefs } from "../src/components/hover/hover.ts";
import { counter, numericEffects } from "../src/components/numeric/counter.ts";
import { slider, sliderRefs } from "../src/components/numeric/slider.ts";
import { dropdown, selectEffects, selectRefs } from "../src/components/select/dropdown.ts";
import { selectListRefs } from "../src/components/select/list.ts";
import { mouseDown, mouseMove, mouseMoveGlobal, mouseUp, type TamborEvent } from "../src/events/event.ts";
import { currentLabelMeasure } from "../src/label.ts";
import { call, render } from "../src/model/component.ts";
import type { Path } from "../src/effects/paths.ts";
import type { Elem } from "../src/views/model.ts";

type State = Record<string, unknown>;

const at = (key: string): Path => [["keypath", key]];
const scratch = (s: State) => ({ extra: s["::extra"], $extra: at("::extra") });

const OPTIONS = [["a", "Ay"], ["b", "Bee"], ["c", "Sea"]] as const;

type Case = Omit<HeadlessAppOptions, "view"> & { view: (s: State) => unknown };

const CASES: Record<string, Case> = {
  counter: {
    view: (s) => call(counter, { num: s["num"], min: -3, max: 3, $num: at("num") }),
    effects: numericEffects,
    state: { num: 0 },
  },
  checkbox: {
    view: (s) => checkbox({ checked: s["on"] as boolean, $checked: at("on") }),
    effects: hoverEffects,
    state: { on: false },
  },
  hover: {
    view: (s) => button("press me", [["toggle", at("on")]], scratch(s)),
    effects: hoverEffects,
    refs: hoverRefs,
    state: { on: false, "::extra": {} },
  },
  select: {
    view: (s) =>
      call(dropdown, {
        selected: s["selected"],
        options: OPTIONS,
        $selected: at("selected"),
        "open?": s["open"],
        "$open?": at("open"),
      }, scratch(s)),
    effects: selectEffects,
    refs: [selectRefs, selectListRefs],
    state: { selected: null, open: false, "::extra": {} },
  },
  slider: {
    view: (s) =>
      call(slider, {
        num: s["num"],
        min: 0,
        max: 50,
        "mdown?": s["mdown"],
        $num: at("num"),
        "$mdown?": at("mdown"),
      }),
    refs: sliderRefs,
    state: { num: 0, mdown: false },
  },
};

/** Through JSON text and back; the host lends the label measures. */
function carried(view: Elem): Elem {
  return JSON.parse(JSON.stringify(view), (_key, value: { type?: unknown } | null) =>
    value?.type === "label" ? { ...value, measure: currentLabelMeasure() } : value,
  ) as Elem;
}

/** Every function in the view except label measures. */
function closures(value: unknown, key = ""): string[] {
  if (typeof value === "function") return key === "measure" ? [] : [key];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => closures(v, k));
}

const EVENTS = [mouseDown, mouseUp, mouseMove, mouseMoveGlobal];

const events: fc.Arbitrary<TamborEvent[]> = fc.array(
  fc
    .record({
      kind: fc.nat(EVENTS.length - 1),
      x: fc.integer({ min: -3, max: 40 }),
      /** the unit-measure header is one row tall */
      y: fc.oneof(fc.constant(0), fc.integer({ min: -3, max: 25 })),
      down: fc.boolean(),
    })
    .map((e) => EVENTS[e.kind]!([e.x, e.y], { down: e.down })),
  { minLength: 20, maxLength: 60 },
);

it.each(Object.entries(CASES))("%s: no closures, and JSON changes no state", (_name, spec) => {
  const view = (s: unknown): Elem => render(spec.view(s as State) as never) as Elem;
  expect(closures(view(spec.state))).toEqual([]);
  let changes = 0;
  fc.assert(
    fc.property(events, (sequence) => {
      const plain = makeHeadlessApp({ ...spec, view });
      const sent = makeHeadlessApp({ ...spec, view: (s) => carried(view(s)) });
      for (const event of sequence) {
        const before = plain.getState();
        plain.send(event);
        sent.send(event);
        expect(sent.getState()).toEqual(plain.getState());
        if (plain.getState() !== before) changes += 1;
      }
    }),
  );
  expect(changes).toBeGreaterThan(50);
});
