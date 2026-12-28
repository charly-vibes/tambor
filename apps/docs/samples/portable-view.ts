/**
 * Purpose: the sample behind the "store a view" guide — the todo app's
 *   view goes to JSON text and back, and the received view answers an
 *   event; a named canvas layer the receiving side can draw.
 * Responsibilities: export `run`, the documented entry, plus the steps
 *   the guide names: store, load, and the layer with its host.
 * Rationale: openspec/changes/archive/2026-12-27-portable-handlers is the design authority.
 *   node imports this file through native type stripping: erasable
 *   syntax and explicit .ts extensions only.
 */

import { canvasLayer, layerHost } from "../../../src/components/canvas_layer/canvas_layer.ts";
import { textareaRefs } from "../../../src/components/textarea/textarea.ts";
import { makeApp, type App } from "../../../src/effects/dispatch.ts";
import { dispatch } from "../../../src/events/dispatch.ts";
import { currentLabelMeasure } from "../../../src/label.ts";
import { fromJson, toJson, type AllowList } from "../../../src/portable.ts";
import { rectangle, type Elem } from "../../../src/views/model.ts";
import { todoApp, todoEffects, todoRefs, todoState, type TodoState } from "../../examples/todo/todo.ts";

/** `portable: true` refuses a view that JSON would change. */
export function makeTodoApp(): App {
  return makeApp({
    view: (state, context) => todoApp(state as TodoState, context),
    state: { ...todoState(), "next-todo-text": "fourth" },
    effects: todoEffects,
    refs: [todoRefs, textareaRefs],
    portable: true,
  });
}

/** The only names a received todo view may use. */
export const ALLOW: AllowList = {
  refs: [...Object.keys(todoRefs), ...Object.keys(textareaRefs)],
  effects: ["add-todo", "set", "update", "delete"],
};

export function store(app: App): string {
  return toJson(app.view());
}

export function load(app: App, text: string): Elem {
  return fromJson(text, { measure: currentLabelMeasure(), refs: app.refs, allow: ALLOW }) as Elem;
}

/** A layer with a name is a node of plain data: the name, size and id. */
export const chart = canvasLayer({
  name: "guide/chart",
  width: 120,
  height: 40,
  draw: (data) => rectangle((data as { readonly width: number }).width, 40),
});

/** The receiving side finds the data behind an id and draws it; pass the
 * result as a backend's `layers` option. */
export function chartHost(series: ReadonlyMap<unknown, object>) {
  return layerHost([chart], (id) => series.get(id));
}

/** Store the view, read it back and click its Add Todo button. */
export function run(): TodoState {
  const app = makeTodoApp();
  const received = load(app, store(app));
  app.dispatch(dispatch(received, { type: "mouse-down", pos: [15, 15] }, "strict", app.refs));
  return app.getState() as TodoState;
}
