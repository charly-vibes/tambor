// Purpose: the todo-item row and the filter toggle of the example.todo
//   app.
// Responsibilities: rowExtraPath / ROW_EXTRA_PATH (the per-row textarea
//   scratch), todoItem (item_layout, item_bindings, delete_emits,
//   complete_toggles), and toggle (toggle_render, toggle_sets_filter).
//   The delete-X strokes are the ambient danger role; the unselected
//   toggle labels are the ambient muted role.
// Rationale: openspec/specs/example-todo/spec.md is the design authority. Split from
//   todo.ts so no file carries both the app shell and the item
//   vocabulary (tambor-272). No behavior beyond the corpus. The delete
//   X reads ambientColor("danger") at render time
//   (add-demo-visual-polish D6): danger.light is exactly the red stroke
//   example.todo.delete_x_geometry pins, and the dark scheme lifts it.
//   The toggle's unselected labels read ambientColor("muted") at render
//   time: muted.light is the accessible 4.5:1 gray (D1) and the dark
//   scheme lifts it to keep the floor on the dark background.

import {
  label as labelNode,
  on,
  spacer,
  withColor,
  checkbox,
  translate,
  withStrokeWidth,
  path,
  type Elem,
} from "../../../src/views/model.ts";
import { horizontalLayout } from "../../../src/views/layout.ts";
import type { Path } from "../../../src/effects/paths.ts";
import { defref } from "../../../src/refs.ts";
import { textarea } from "../../../src/components/textarea/textarea.ts";
import { initialTextareaExtra } from "../../../src/components/textarea/edit.ts";
import type { TodoItem } from "./todo.ts";
import { ambientColor } from "../../../src/render/ambient-theme.ts";

/** The checkbox's update of the complete flag. */
export const negate = defref("todo/not", () => (flag: unknown) => flag !== true);

export function deleteX(): Elem {
  const danger = ambientColor("danger");
  return [
    withStrokeWidth(3, withColor(danger, path([0, 0], [10, 10]))),
    withStrokeWidth(3, withColor(danger, path([10, 0], [0, 10]))),
  ];
}

// The textarea scratch of a row's description editor, addressed by the
// visible index so rows never share editing state.

export function rowExtraPath(visibleIndex: number): Path {
  return [
    ["keypath", "::extra"],
    ["keypath", `textarea-${visibleIndex}`],
  ];
}

// The default scratch for a standalone row (tests, single-item views).
const ROW_EXTRA_PATH: Path = [
  ["keypath", "::extra"],
  ["keypath", "textarea-0"],
];

// The todo-item row (item_layout, item_bindings, delete_emits,
// complete_toggles): the delete X translated by (5, 5) whose pointer
// down returns exactly delete with the todo path, the checkbox
// translated by (10, 4) bound to the todo's complete flag, a 10 px
// spacer, and the textarea bound to the description — the binding
// paths run through the todo path.
export function todoItem(todo: TodoItem, $todo: Path, extraPath: Path = ROW_EXTRA_PATH): Elem {
  const del = on("mouse-down", [["delete", $todo]], deleteX());
  const complete: Path = [...$todo, ["keypath", "complete?"]];
  const cb = on(
    "mouse-down",
    [["update", complete, negate()]],
    checkbox(todo["complete?"] === true),
  );
  const ta = textarea({
    text: todo.description,
    textPath: [...$todo, ["keypath", "description"]],
    extraPath,
    focus: null,
    state: initialTextareaExtra(),
    font: null,
    now: 0,
  });
  // the checkbox draws 12 wide, so the 10 px spacer follows at its
  // right edge and the textarea after it
  const spacerX = 10 + 12;
  return [
    translate(5, 5, del),
    translate(10, 4, cb),
    translate(spacerX, 0, spacer(10, 0)),
    translate(spacerX + 10, 0, ta),
  ];
}

// The toggle (toggle_render, toggle_sets_filter): the option labels,
// the selected one plain and the others muted and clickable, separated
// by 5 px spacers; clicking a non-selected option returns set with the
// selected path and that option, and the selected option itself handles
// nothing. The muted ink is the ambient role resolved at render time —
// the accessible inactive ink meeting the 4.5:1 floor in both schemes
// (add-demo-visual-polish D1; tambor-71u).
export function toggle(
  options: readonly string[],
  selected: string,
  $selected: Path,
): Elem {
  const muted = ambientColor("muted");
  const out: Elem[] = [];
  options.forEach((opt, i) => {
    if (i > 0) out.push(spacer(5, 0));
    if (opt === selected) {
      out.push(labelNode(opt));
    } else {
      out.push(
        on("mouse-down", [["set", $selected, opt]], withColor(muted, labelNode(opt))),
      );
    }
  });
  return horizontalLayout(out);
}

