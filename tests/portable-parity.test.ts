/**
 * Purpose: the parity property of portable handlers — an app whose view
 *   goes through JSON before every event behaves like one without that
 *   step.
 * Responsibilities: for every converted component, random events reach
 *   the same intents and state on both, and change the state often
 *   enough, for every event kind the component answers.
 * Rationale: openspec/specs/event-model/spec.md "Views can be checked and
 *   carried".
 */

import { expect, it } from "vitest";
import fc from "fast-check";

import { FOCUS_PATH, topEventHandler, topView } from "../src/app/top.ts";
import { button, checkbox, hoverEffects, hoverRefs } from "../src/components/hover/hover.ts";
import { counter, numericEffects } from "../src/components/numeric/counter.ts";
import { slider, sliderRefs } from "../src/components/numeric/slider.ts";
import { scrollbarRefs } from "../src/components/scrollview/scrollbar.ts";
import { dropdown, selectEffects, selectRefs } from "../src/components/select/dropdown.ts";
import { selectListRefs } from "../src/components/select/list.ts";
import {
  applyTextareaIntents,
  initialTextareaExtra,
  type TextareaExtra,
  type TextareaProfile,
} from "../src/components/textarea/edit.ts";
import { textarea, textareaRefs } from "../src/components/textarea/textarea.ts";
import { defaultHandler, makeApp, type EffectMap, type StateHandler } from "../src/effects/dispatch.ts";
import { select, type Path } from "../src/effects/paths.ts";
import {
  clipboard,
  keyPress,
  mouseDown,
  mouseMove,
  mouseMoveGlobal,
  mouseUp,
  scroll,
  type EventKind,
  type TamborEvent,
} from "../src/events/event.ts";
import { call, render, type ComponentCall } from "../src/model/component.ts";
import { fromJson, toJson } from "../src/portable.ts";
import type { Refs } from "../src/refs.ts";
import { bounds, defaultMeasure, rectangle, type Elem, type Vec2 } from "../src/views/model.ts";
import { fileSelectorRefs, itemSelector } from "../apps/examples/file_selector/fileSelector.ts";
import { todoApp, todoEffects, todoRefs, todoState, type TodoState } from "../apps/examples/todo/todo.ts";
import { scanOf } from "./helpers/scan.ts";
import { svView } from "./helpers/scrollview.ts";
import { vlView } from "./helpers/virtual_list.ts";

type State = Record<string, unknown>;

interface Case {
  readonly view: (state: State) => Elem;
  readonly state: State;
  readonly refs: Refs;
  readonly effects?: readonly EffectMap[];
  readonly handler?: StateHandler;
  /** a state whose view shows every handler, when the first does not */
  readonly shows?: State;
  /** events without a position this component answers */
  readonly typed?: fc.Arbitrary<TamborEvent>;
  /** event kinds that must each change the state at least once */
  readonly answers: readonly EventKind[];
}

const at = (key: string): Path => [["keypath", key]];
const view = (c: ComponentCall): Elem => render(c) as Elem;
const scratch = (s: State) => ({ extra: s["::extra"], $extra: at("::extra") });

const focusEffects: EffectMap = { "request-focus": (_ctx, path) => [["set", FOCUS_PATH, path]] };

/** The textarea's edit intents applied, everything else as by default. */
const editing = (profile: TextareaProfile = "membrane"): StateHandler => (state, effects, ctx) => {
  const edited = applyTextareaIntents(state, effects, { profile, refs: ctx.refs });
  return defaultHandler(edited.state, edited.external, ctx);
};

const KEYS = ["a", " ", "enter", "backspace", "delete", "left", "right", "up", "down", "home", "end", "z", "y"];

const typed: fc.Arbitrary<TamborEvent> = fc.oneof(
  { weight: 4, arbitrary: fc.tuple(fc.constantFrom(...KEYS), fc.constantFrom([], [], ["shift"], ["ctrl"]))
    .map(([key, mods]) => keyPress(key, { mods })) },
  { weight: 1, arbitrary: fc.constantFrom("copy", "cut", "pasted").map((data) => clipboard(data)) },
);

const textareaCase = (profile: TextareaProfile): Case => ({
  view: (s) =>
    textarea({
      text: s["text"] as string,
      textPath: at("text"),
      extraPath: at("textarea-state"),
      focus: select(s, FOCUS_PATH),
      state: s["textarea-state"] as TextareaExtra,
      font: null,
      profile,
      ...(profile === "extended" && { metrics: { lineHeight: 1 } }),
    }),
  state: { text: "hello world\nbye", "textarea-state": initialTextareaExtra() },
  refs: textareaRefs,
  effects: [focusEffects],
  handler: editing(profile),
  typed,
  answers: ["mouse-down", "mouse-move", "mouse-up", "key-press", "clipboard"],
});

const CASES: Readonly<Record<string, Case>> = {
  counter: {
    view: (s) => view(call(counter, { num: s["num"], min: -3, max: 3, $num: at("num") })),
    state: { num: 0 },
    refs: hoverRefs,
    effects: [numericEffects],
    answers: ["mouse-down"],
  },
  checkbox: {
    view: (s) => view(checkbox({ checked: s["on"] as boolean, $checked: at("on") })),
    state: { on: false },
    refs: [],
    effects: [hoverEffects],
    answers: ["mouse-down"],
  },
  hover: {
    view: (s) => view(button("press me", [["toggle", at("on")]], scratch(s))),
    state: { on: false, "::extra": {} },
    refs: hoverRefs,
    effects: [hoverEffects],
    answers: ["mouse-down", "mouse-move", "mouse-move-global"],
  },
  select: {
    view: (s) =>
      view(
        call(dropdown, {
          selected: s["selected"],
          options: [["a", "Ay"], ["b", "Bee"], ["c", "Sea"]],
          $selected: at("selected"),
          "open?": s["open"],
          "$open?": at("open"),
        }, scratch(s)),
      ),
    state: { selected: null, open: false, "::extra": {} },
    shows: { selected: null, open: true, "::extra": {} },
    refs: [selectRefs, selectListRefs],
    effects: [selectEffects],
    answers: ["mouse-down", "mouse-move", "mouse-move-global"],
  },
  slider: {
    view: (s) =>
      view(
        call(slider, {
          num: s["num"],
          min: 0,
          max: 50,
          "mdown?": s["mdown"],
          $num: at("num"),
          "$mdown?": at("mdown"),
        }),
      ),
    state: { num: 0, mdown: false },
    refs: sliderRefs,
    answers: ["mouse-down", "mouse-up", "mouse-move-global"],
  },
  "scrollview and scrollbars": {
    view: (s) => svView({ offset: s["offset"] as Vec2, viewport: [200, 200], body: rectangle(500, 500) }),
    state: { offset: [0, 0] },
    refs: scrollbarRefs,
    answers: ["scroll", "mouse-down", "mouse-move", "mouse-up"],
  },
  "virtual list": {
    view: (s) => vlView({ count: 100, rowHeight: 16, offset: s["offset"] as Vec2, viewport: [200, 200] }),
    state: { offset: [0, 0] },
    refs: scrollbarRefs,
    answers: ["scroll", "mouse-down", "mouse-move", "mouse-up"],
  },
  "textarea, membrane": textareaCase("membrane"),
  "textarea, extended": textareaCase("extended"),
  "todo example": {
    view: (s) => todoApp(s as unknown as TodoState, { focus: select(s, FOCUS_PATH) }),
    state: { ...todoState() },
    refs: [todoRefs, textareaRefs],
    effects: [todoEffects, focusEffects],
    handler: editing(),
    typed,
    answers: ["mouse-down", "key-press"],
  },
  "file selector": {
    view: (s) =>
      itemSelector(["apple", "banana", "cherry"], {
        selected: s["selected"] as ReadonlySet<string>,
        strFilter: s["str-filter"] as string,
      }),
    state: { selected: new Set<string>(), "str-filter": "" },
    refs: [fileSelectorRefs, textareaRefs],
    effects: [focusEffects],
    handler: editing(),
    answers: ["mouse-down"],
  },
};

/** The view as a receiver of its JSON text gets it. */
const sent = (elem: Elem): Elem => fromJson(toJson(elem), { measure: defaultMeasure }) as Elem;
const kept = (elem: Elem): Elem => elem;

/** One app over the case, its view carried or not; send answers the intents. */
function host(spec: Case, carry: (elem: Elem) => Elem) {
  const app = makeApp({
    view: (s) => spec.view(s as State),
    state: spec.state,
    refs: spec.refs,
    effects: spec.effects,
    handler: spec.handler,
    /** one instant, so a second click is a double click on both hosts */
    now: () => 0,
  });
  return {
    state: () => app.getState(),
    send(event: TamborEvent) {
      const intents = topEventHandler(app.getState(), topView(carry(app.view())), event, app);
      app.dispatch(intents);
      return intents;
    },
  };
}

/** Points just inside every handler of the first view. */
function targets(elem: Elem): Vec2[] {
  return scanOf(elem)
    .filter(({ node }) => node.type === "handler" || node.type === "handlers" || node.type === "button")
    .flatMap(({ x, y }): Vec2[] => [[x + 1, y], [x + 3, y + 3], [x + 9, y + 2]]);
}

const POINTERS = [mouseDown, mouseDown, mouseUp, mouseMove, mouseMoveGlobal, scroll];

function events(spec: Case): fc.Arbitrary<TamborEvent[]> {
  const first = spec.view(spec.shows ?? spec.state);
  const [w, h] = bounds(first);
  const anywhere = fc.tuple(fc.integer({ min: -3, max: w + 3 }), fc.integer({ min: -3, max: h + 3 }));
  const pointer = fc
    .record({
      make: fc.constantFrom(...POINTERS),
      pos: fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...targets(first)) }, { weight: 1, arbitrary: anywhere }),
      down: fc.boolean(),
      delta: fc.tuple(fc.integer({ min: -40, max: 40 }), fc.integer({ min: -40, max: 40 })),
    })
    .map(({ make, pos, down, delta }) => make(pos, { down, delta }));
  const event = spec.typed === undefined
    ? pointer
    : fc.oneof({ weight: 2, arbitrary: pointer }, { weight: 1, arbitrary: spec.typed });
  return fc.array(event, { minLength: 20, maxLength: 60 });
}

/** state as comparable text: a selected set would read as empty */
const text = (state: unknown) => JSON.stringify(state, (_key, v: unknown) => (v instanceof Set ? [...v] : v));

/** Sends both hosts one sequence; records the event kinds that changed the state. */
function lockstep(spec: Case, sequence: readonly TamborEvent[], changes: EventKind[]): void {
  const plain = host(spec, kept);
  const carried = host(spec, sent);
  for (const event of sequence) {
    const before = text(plain.state());
    expect(carried.send(event)).toEqual(plain.send(event));
    expect(carried.state()).toEqual(plain.state());
    if (text(plain.state()) !== before) changes.push(event.type);
  }
}

it.each(Object.entries(CASES))("a round trip changes nothing: %s", (_name, spec) => {
  const changes: EventKind[] = [];
  fc.assert(
    fc.property(events(spec), (sequence) => lockstep(spec, sequence, changes)),
    { seed: 1, numRuns: 40 },
  );
  expect(changes.length).toBeGreaterThan(50);
  expect([...new Set(changes)]).toEqual(expect.arrayContaining([...spec.answers]));
}, 30_000);
