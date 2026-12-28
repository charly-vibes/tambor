// Purpose: the dropdown-list component of components.select — the open
//   list of rows.
// Responsibilities: the list box and its rows: row width is the widest
//   label plus 24, a row is label height plus 4 tall, the box has 8
//   padding on y and rounded corners of 4 (list_geometry); rows are at
//   least 44 px tall on touch devices (touch_rows); a pointer down on a
//   row returns select with the selected path and the row value
//   (row_select_effect); the selected row fill is the ambient accent
//   role with a white label and a hovered row a light gray fill
//   (row_visuals); per-row hover flags live in extra keyed by the
//   row's hover key, entered on mouse-move over the body and left on a
//   global mouse-move outside
//   (row_hover_keyed, with the effect shapes from components.hover).
// Rationale: openspec/specs/components-select/spec.md is the design authority — never
//   improvise semantics beyond its constraint rows. The box is the list
//   node: a rounded rectangle behind the rows, so a rounded-rectangle
//   presence in the tree is what "the list is part of the view" reads
//   as. Each row draws a spacer at its full extent so the row is
//   clickable across its width without inventing fills for plain rows.
//   Row colors are not decided here: row.look says which token each
//   state uses, rowLook looks it up, and the ambient role resolves it at
//   render time (add-demo-visual-polish D6, add-component-looks). The
//   exported fills name the light tokens the corpus pins. A hovered
//   row's leave handler is the select/row-leave ref of selectListRefs.

import { defineComponent, type Props } from "../../model/component.ts";
import type { Path } from "../../effects/paths.ts";
import { MIN_TARGET } from "../../app/touch.ts";
import { ambientColor } from "../../render/ambient-theme.ts";
import { tokenValue } from "../../ui/theme.ts";
import {
  label as labelNode,
  on,
  rectangle,
  roundedRectangle,
  spacer,
  translate,
  withColor,
  type Color,
  type Elem,
  type Vec2,
} from "../../views/model.ts";
import type { Options } from "./types.ts";
import { hoverFlag, hoverKey } from "./hover.ts";
import { rowLook, type RowState } from "./row-look_generated.ts";
import { defref, type RefMap } from "../../refs.ts";

// row_visuals colors in the light scheme, pinned by the corpus. The
// drawn colors come from rowLook through the ambient theme.
export const SELECTED_FILL: Color = tokenValue("accent", "light");
export const HOVER_FILL: Color = tokenValue("hover", "light");
export const WHITE: Color = tokenValue("on-accent", "light");

// list_geometry: the row width is the widest label plus 24, a row is
// label height plus 4 tall, the box has 8 padding on y and rounded
// corners of 4.
export const ROW_PAD_X = 24;
export const ROW_PAD_Y = 4;
export const BOX_PAD_Y = 8;
export const BOX_RADIUS = 4;

/** A global move outside the hovered row clears its flag (the bounds
 * check is inclusive at the upper edge). */
const rowLeave = defref(
  "select/row-leave",
  (d: { readonly hoverPath: Path; readonly w: number; readonly h: number }) =>
    (pos: Vec2): readonly unknown[] =>
      pos[0] < 0 || pos[0] > d.w || pos[1] < 0 || pos[1] > d.h
        ? [["set", d.hoverPath, false]]
        : [],
);

export const selectListRefs: RefMap = rowLeave.refs;

// row_visuals: the row's fill and label for its state. The background and
// foreground tokens are the shell's own colors, so they draw nothing
// extra: the surface shows through and the label inherits its ink.
function rowVisuals(state: RowState, text: string, width: number, height: number): Elem[] {
  const { bg, fg } = rowLook(state);
  const labelElem = labelNode(text);
  const visuals: Elem[] = [spacer(width, height)];
  if (bg !== "background") visuals.push(withColor(ambientColor(bg), rectangle(width, height)));
  visuals.push(fg === "foreground" ? labelElem : withColor(ambientColor(fg), labelElem));
  return visuals;
}

export const dropdownList = defineComponent(
  "dropdown-list",
  [{ keys: ["selected", "options", "touch"] }],
  (props: Props) => {
    const selected = props["selected"];
    const options = props["options"] as Options;
    const touch = props["touch"] === true;
    const $selected = props["$selected"] as Path;
    const extra = props["extra"] as Record<string, unknown>;
    const $extra = props["$extra"] as Path;

    // list_geometry: row width is the widest label plus 24; a row is
    // label height plus 4 tall — at least 44 px on touch (touch_rows).
    // Measure each label once.
    const measures = options.map(([, text]) => labelNode(text).measure(text));
    const rowWidth = Math.max(0, ...measures.map(([w]) => w)) + ROW_PAD_X;

    // one row per option, in order: a pointer down returns select with
    // the selected path and the row value (row_select_effect); the
    // hover flag lives in extra under the row's hover key
    // (row_hover_keyed)
    const rows: Elem[] = [];
    let y = BOX_PAD_Y;
    let rowsHeight = 0;
    options.forEach(([value, text], i) => {
      // list_geometry: a row is label height plus 4 tall — at least
      // 44 px on touch (touch_rows)
      const rowHeight = Math.max(
        measures[i]![1] + ROW_PAD_Y,
        touch ? MIN_TARGET : 0,
      );
      const hovered = hoverFlag(extra, value);
      const isSelected = value === selected;
      const hoverPath: Path = [...$extra, ["keypath", hoverKey(value)]];

      const visuals = rowVisuals({ selected: isSelected, hover: hovered }, text, rowWidth, rowHeight);

      // hover shapes from components.hover: entering sets the flag true
      // on a mouse-move over the body, leaving sets it false on a
      // global mouse-move outside the row
      const moveIn = hovered ? [] : [["set", hoverPath, true]];
      const moveGlobal = hovered ? rowLeave({ hoverPath, w: rowWidth, h: rowHeight }) : [];

      rows.push(
        translate(
          0,
          y,
          on(
            "mouse-down",
            [["select", $selected, value]],
            on("mouse-move", moveIn, on("mouse-move-global", moveGlobal, visuals)),
          ),
        ),
      );
      y += rowHeight;
      rowsHeight += rowHeight;
    });

    // the box: rounded corners of 4 and 8 padding on y (list_geometry)
    const box = roundedRectangle(rowWidth, 2 * BOX_PAD_Y + rowsHeight, BOX_RADIUS);
    return [box, ...rows];
  },
);
