// Purpose: the example.todo app (openspec/specs/example-todo/spec.md) — the todo
//   views: the delete X, the todo-item row, the todo-list spacing, and
//   the filter fns and paths that keep every visible item's edits on
//   the underlying list.
// Responsibilities: deleteX (two 3 px red strokes, bounds [10, 10]);
//   todoItem (delete X at translate(5, 5) whose pointer down returns
//   delete with the todo path, a checkbox at translate(10, 4) bound to
//   the complete flag, a 10 px spacer and a textarea bound to the
//   description); todoList (a vertical layout with a spacer of height 5
//   interposed between rows, row offsets differing by row height plus 5
//   plus the gap); the filter fns (unfiltered shows every todo, active
//   shows complete? false, complete shows complete? true, an unknown
//   filter shows all) and the visible-row builder whose item paths are
//   todos then by-key id.
// Rationale: openspec/specs/example-todo/spec.md is the design authority — never
//   improvise semantics beyond its constraint rows. The central
//   subtlety is that the list shown is filter(filter-fn, todos), yet
//   every item path still reaches the original list: each row's $todo
//   is the todos path then by-key of the todo's id, so select, set,
//   toggle and delete reach the same todo however the list has changed
//   since the view was made (state.paths by-key). Pointer handlers
//   receive the local position and the event (the K5 additive ruling).
//   No behavior beyond the corpus.

import {
  bounds,
  button,
  height,
  keyed,
  spacer,
  translate,
  type Elem,
} from "../../../src/views/model.ts";
import {verticalLayout } from "../../../src/views/layout.ts";
import type { Path, Pred } from "../../../src/effects/paths.ts";
import type { EffectMap } from "../../../src/effects/dispatch.ts";
import { wrapOn } from "../../../src/events/bubble.ts";
import type { IntentList } from "../../../src/views/model.ts";
import { defref, type RefMap } from "../../../src/refs.ts";
import { textarea } from "../../../src/components/textarea/textarea.ts";
import { initialTextareaExtra } from "../../../src/components/textarea/edit.ts";
import { negate, todoItem, toggle } from "./items.ts";

export { deleteX, todoItem, toggle } from "./items.ts";

// The todo item shape of the example.
export interface TodoItem {
  /** stable across removals and reorders; never given out twice */
  readonly id: number;
  readonly description: string;
  readonly "complete?"?: boolean;
}

// The todo app state shape of the example; selected-filter defaults to
// the unfiltered option when absent (filter_default).
export interface TodoState {
  readonly todos: readonly TodoItem[];
  readonly "next-todo-text": string;
  readonly "next-todo-id": number;
  readonly "selected-filter"?: string;
}

// The example's initial data: first (open), second (open), third
// (complete).
export function todoState(): TodoState {
  return {
    todos: [
      { id: 1, description: "first", "complete?": false },
      { id: 2, description: "second", "complete?": false },
      { id: 3, description: "third", "complete?": true },
    ],
    "next-todo-text": "",
    "next-todo-id": 4,
    "selected-filter": "all",
  };
}

/** add-todo (add_appends): appends a todo with the next id, the carried
 * description and complete? false to the end of the underlying list. The
 * id counter sits beside the list. An app installs the map, so
 * app.dispatch applies it. */
export const todoEffects: EffectMap = {
  "add-todo": (_ctx, ...raw: unknown[]) => {
    const $todos = raw[0] as Path;
    const text = raw[1] as string;
    return [[
      "update",
      $todos.slice(0, -1),
      (state: TodoState): TodoState => {
        const id = state["next-todo-id"];
        return {
          ...state,
          todos: [...state.todos, { id, description: text, "complete?": false }],
          "next-todo-id": id + 1,
        };
      },
    ]];
  },
};

// The state paths the app edits.
export const TODOS_PATH: Path = [["keypath", "todos"]];
export const NEXT_TEXT_PATH: Path = [["keypath", "next-todo-text"]];
export const FILTER_PATH: Path = [["keypath", "selected-filter"]];

// The toggle's options.
export const FILTER_OPTIONS = ["all", "active", "complete"] as const;

// The filter fns: unfiltered shows every todo, active shows todos with
// complete? false and complete shows todos with complete? true; an
// unknown filter name (or a missing one) shows all — the port's
// unknown_filter_all advisory, where the original fell back to a
// keyword that hides everything (filter_default, filter_fns,
// unknown_filter_all).
export function filterFn(name: string | undefined): Pred {
  switch (name) {
    case "active":
      return (t) => (t as TodoItem)["complete?"] !== true;
    case "complete":
      return (t) => (t as TodoItem)["complete?"] === true;
    default:
      return () => true;
  }
}

/** The Enter middleware: the new-todo textarea's newline is replaced by
 * the Add Todo button's effects. */
const enterAdds = defref(
  "todo/enter-adds",
  (adds: IntentList) => (defaultHandler: () => IntentList, key: unknown): IntentList => {
    const inner = defaultHandler();
    if (key !== "enter") return inner;
    const intent = inner.find(
      (candidate) => candidate[0] === "insert-newline" && pathEqual(candidate[1] as Path, NEXT_TEXT_PATH),
    );
    if (intent === undefined) return inner;
    // enter_adds: the button's two effects replace the newline
    return [...inner.filter((candidate) => candidate !== intent), ...adds];
  },
);

/** The names todoApp's views carry; its textareas need textareaRefs too. */
export const todoRefs: RefMap = { ...negate.refs, ...enterAdds.refs };

// The delete X and the item/toggle vocabulary live in ./items.ts;
// re-exported here (delete_x_geometry).

// The scratch of the new-todo textarea.
export const NEW_TODO_EXTRA_PATH: Path = [
  ["keypath", "::extra"],
  ["keypath", "textarea-new-todo"],
];

// The two effects the Add Todo button and the Enter shortcut both
// return (add_button, enter_adds).
function addTodoEffects(state: TodoState): IntentList {
  return [
    ["add-todo", TODOS_PATH, state["next-todo-text"]],
    ["set", NEXT_TEXT_PATH, ""],
  ];
}

// Deep equality for paths (the focus rule's comparison, reused to pin
// the Enter middleware to the new-todo textarea only).
function pathEqual(a: Path, b: Path): boolean {
  if (a.length !== b.length) return false;
  return a.every((step, i) => {
    const other = b[i] as readonly unknown[];
    if (!Array.isArray(step) || !Array.isArray(other)) return false;
    return step.length === other.length && step.every((v, j) => v === other[j]);
  });
}

// The todo-app view (new_todo_layout, filter_default): the Add Todo
// button and a new-todo textarea with an Enter shortcut — the textarea
// translated by (10, 10) beside the button's right edge — then a 10 px
// spacer, the toggle, a 10 px spacer, and the filtered list. The
// context focus flows to the textareas; a missing selected-filter
// defaults to the unfiltered option. The Enter middleware wraps the
// whole app as its root wrap-on node (event.bubble wrap_on_middleware):
// the laid-out body stays plain view nodes, and on the enter key the
// focused new-todo textarea's insert-newline intent is replaced with
// the Add Todo button's two effects (enter_adds,
// enter_unfocused_nothing, other_keys_default — any other key passes
// through to the textarea's default effects unchanged).
export function todoApp(state: TodoState, context: { focus?: unknown } = {}): Elem {
  const focus = context.focus ?? null;
  const btn = button("Add Todo", addTodoEffects(state));
  // the textarea is translated by (10, 10) beside the button's right
  // edge, keyed as the focus anchor (keyed_rows: the drawn element
  // carries data-id="new-todo" so a host re-finds it to restore focus)
  const ta = keyed("new-todo", translate(bounds(btn)[0] + 10, 10, textarea({
    text: state["next-todo-text"],
    textPath: NEXT_TEXT_PATH,
    extraPath: NEW_TODO_EXTRA_PATH,
    focus,
    state: initialTextareaExtra(),
    font: null,
    now: 0,
  })));
  const top: Elem = [btn, ta];
  const toggleRow = toggle(FILTER_OPTIONS, state["selected-filter"] ?? "all", FILTER_PATH);
  const list: Elem = todoList(todoRows(state));
  const body: Elem = verticalLayout([top, spacer(0, 10), toggleRow, spacer(0, 10), list]) ?? top;
  return wrapOn([["key-press", enterAdds(addTodoEffects(state))]], body);
}
// The todo-list: a vertical layout with a spacer of height 5
// interposed between rows, so row offsets differ by row height plus 5
// plus the gap (list_spacing). Zero rows lay out to nothing
// (layout_empty_nil).
export function todoList(rows: readonly Elem[], gap = 1): readonly Elem[] | null {
  if (rows.length === 0) return null;
  const out: Elem[] = [rows[0] as Elem];
  let y = height(rows[0] as Elem) + gap;
  for (const row of rows.slice(1)) {
    out.push(translate(0, y, spacer(0, 5)));
    y += 5;
    out.push(translate(0, y, row));
    y += height(row) + gap;
  }
  return out;
}

// The rows the app shows: the todos under the selected filter's
// predicate, each addressed by its id (filtered_paths_original), so an
// intent from a view older than the state reaches that todo or none.
// Each row is a keyed wrapper carrying the todo's id (keyed_rows): the
// same identity the item intents address by-key anchors the row in the
// drawn tree, and the zero translate gives the key a node to anchor
// (groups cannot be keyed).
export function todoRows(state: TodoState, $todos: Path = TODOS_PATH): readonly Elem[] {
  const pred = filterFn(state["selected-filter"]);
  return state.todos
    .filter((todo) => pred(todo))
    .map((todo) =>
      keyed(
        todo.id,
        translate(0, 0, todoItem(todo, [...$todos, ["by-key", "id", todo.id]])),
      ),
    );
}
