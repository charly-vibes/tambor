/**
 * Purpose: portable handlers — the scrollview, scrollbars and virtual list
 *   put no closure of their own in a view.
 * Responsibilities: each view survives a JSON round trip unchanged, and
 *   wheel and bar drags end in the same states through that round trip.
 * Rationale: openspec/changes/portable-handlers/specs/event-model/spec.md
 *   "Shipped components are portable".
 */

import { expect, it } from "vitest";

import { topEventHandler } from "../src/app/top.ts";
import { scrollbarRefs } from "../src/components/scrollview/scrollbar.ts";
import { dragScrollf } from "../src/components/scrollview/gates.ts";
import { makeApp } from "../src/effects/dispatch.ts";
import { mouseDown, mouseMove, mouseUp, scroll, type TamborEvent } from "../src/events/event.ts";
import { rectangle, type Elem } from "../src/views/model.ts";
import { OFFSET_PATH, svView } from "./helpers/scrollview.ts";
import { vlView } from "./helpers/virtual_list.ts";

const roundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** a wheel, a vertical bar drag, then (for the scrollview) a horizontal one */
const EVENTS: readonly TamborEvent[] = [
  { ...scroll([10, 10]), delta: [30, 40] } as TamborEvent,
  mouseDown([203, 100]),
  mouseMove([203, 130]),
  mouseMove([203, 160]),
  mouseUp([203, 160]),
  mouseDown([50, 203]),
  mouseMove([90, 203]),
  mouseUp([90, 203]),
];

const VIEWS = [
  {
    name: "scrollview",
    changes: 4,
    view: (offset: [number, number]): Elem =>
      svView({ offset, viewport: [200, 200], body: rectangle(500, 500) }),
  },
  {
    name: "virtual list",
    changes: 3,
    view: (offset: [number, number]): Elem =>
      vlView({ count: 100, rowHeight: 16, offset, viewport: [200, 200] }),
  },
];

/** the state after each event, with the view and state carried or not */
function run(view: (offset: [number, number]) => Elem, carry: <T>(value: T) => T): unknown[] {
  const app = makeApp({ view: () => null, state: { offset: [0, 0] }, refs: scrollbarRefs });
  return EVENTS.map((event) => {
    const { offset } = app.getState() as { offset: [number, number] };
    app.dispatch(topEventHandler(app.getState(), carry(view(offset)), event, app));
    app.dispatch(["set", [], carry(app.getState())]);
    return app.getState();
  });
}

/** where a value holds a function; the host lends label measures */
function closuresIn(value: unknown, path = ""): string[] {
  if (typeof value === "function") return path.endsWith("/measure") ? [] : [path];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => closuresIn(child, `${path}/${key}`));
}

it.each(VIEWS)("$name: the view holds no closure", ({ view }) => {
  expect(closuresIn(view([10, 20]))).toEqual([]);
});

it.each(VIEWS)("$name: drags end in the same states through JSON", ({ view, changes }) => {
  const plain = run(view, (value) => value);
  expect(run(view, roundTrip)).toEqual(plain);
  const offsets = plain.map((s) => JSON.stringify((s as { offset: unknown }).offset));
  expect(new Set(offsets).size).toBeGreaterThanOrEqual(changes);
});

it("the touch drag function is data", () => {
  const drag = dragScrollf([500, 500], [200, 200], OFFSET_PATH);
  expect(roundTrip(drag)).toStrictEqual(drag);
});
