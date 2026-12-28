/**
 * Purpose: contract tests of what the top handler calls from the state.
 * Responsibilities: a list written to scroll-state is inert, and a drag
 *   started with a list still emits it.
 * Rationale: openspec/specs/app-toplevel/spec.md "A list in the state is
 *   never called". The test names are the scenario name the
 *   .espectacular contract selects.
 */

import { expect, it } from "vitest";

import { SCROLL_STATE_PATH, makeTopApp } from "../src/app/top.ts";
import { defaultHandler, type Effect } from "../src/effects/dispatch.ts";
import { select } from "../src/effects/paths.ts";
import { keyPress, mouseDown, mouseMove, mouseUp } from "../src/events/event.ts";
import { fromJson } from "../src/portable.ts";
import { on, spacer, type Elem } from "../src/views/model.ts";

/** A received view that may only set writes a list to the drag state. */
it.each([
  ["by its path", SCROLL_STATE_PATH],
  ["through MAP-VALS", ["MAP-VALS", ["keypath", "scroll-state"]]],
])("a list in the state is never called: written, %s", (_how, path) => {
  const forged = { scrollf: [["app/wipe"]], mpos: [0, 0] };
  const sent = JSON.stringify(on("key-press", [["set", path, forged]]));
  const received = fromJson(sent, { measure: () => [0, 0], allow: { refs: [], effects: ["set"] } }) as Elem;
  const effects: Effect[] = [];
  const app = makeTopApp({
    view: () => [on("mouse-down", () => [["start-scroll", () => []]], spacer(10, 10)), received],
    handler: (state, batch, ctx) => {
      effects.push(...batch);
      return defaultHandler(state, batch.filter(([type]) => type !== "app/wipe"), ctx);
    },
  });
  // a real drag leaves ::top-extra behind
  app.send(mouseDown([1, 1]));
  app.send(mouseUp([1, 1]));
  app.send(keyPress("a"));
  expect(select(app.getState(), SCROLL_STATE_PATH)).toEqual(forged);
  effects.length = 0;
  app.send(mouseMove([2, 2]));
  expect(effects).toEqual([]);
});

/** The list an intent carries was admitted with its view. */
it("a list in the state is never called: a listed drag still emits its list", () => {
  const list: Effect[] = [["set", [["keypath", "a"]], 1]];
  const effects: Effect[] = [];
  const app = makeTopApp({
    view: () => on("mouse-down", [["start-scroll", list]], spacer(10, 10)),
    handler: (state, batch, ctx) => {
      effects.push(...batch);
      return defaultHandler(state, batch, ctx);
    },
  });
  app.send(mouseDown([1, 1]));
  effects.length = 0;
  app.send(mouseMove([2, 2]));
  app.send(mouseMove([3, 3]));
  expect(effects).toEqual([...list, ...list]);
});
