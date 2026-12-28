// Purpose: the dropdown component of components.select — the header
//   and the open?/close wrapper around dropdown-list, plus the select
//   effect map.
// Responsibilities: the dropdown declares selected, options, open? and
//   touch; open? is component-local state read from the per-call-site
//   extra scratch (the defui *open?* pattern); the header shows the
//   label of the first option whose value equals selected, or a muted
//   "no selection" when none matches or selected is nil; a pointer down
//   on the header returns the effect that updates open? with logical
//   not; an open dropdown renders the list translated below the header
//   by the header's measured height plus a 4 px gap; the select intent
//   is intercepted and expanded to select followed by the effect that
//   sets open? to false; the select effect sets the selected path to
//   the value. The update function and the interceptor are the
//   select/not and select/close refs of selectRefs; an app that opens a
//   dropdown also installs selectListRefs.
// Rationale: openspec/specs/components-select/spec.md is the design authority — never
//   improvise semantics beyond its constraint rows. The header toggle
//   is the update-with-not effect (header_toggles). The corpus
//   specifies gray for the no-selection text without a value; the
//   header reads it as the ambient muted role at render time
//   (add-demo-visual-polish D6/D1), whose light tone is the neutral
//   accessible gray (r = g = b, the 4.5:1 floor). The open body is a
//   bare sequence, and painters superimpose bare-sequence children at
//   the same origin, so an untranslated list paints over the header:
//   the list carries a translate past the header label's own measured
//   height (add-demo-visual-polish).

import { call, defineComponent, render, type Props } from "../../model/component.ts";
import type { Path } from "../../effects/paths.ts";
import type { EffectMap } from "../../effects/dispatch.ts";
import {
  height,
  label as labelNode,
  on,
  translate,
  withColor,
  type Elem,
} from "../../views/model.ts";
import { onPairs } from "../../events/bubble.ts";
import type { Options } from "./types.ts";
import { dropdownList } from "./list.ts";
import { ambientColor } from "../../render/ambient-theme.ts";
import { defref, type RefMap } from "../../refs.ts";

export const NO_SELECTION = "no selection";

// The gap between the header's bottom edge and the open list's top.
export const HEADER_GAP = 4;

// Logical not, the header toggle's update function (header_toggles).
export const not = (old: unknown): unknown => !old;

const negate = defref("select/not", () => not);

/** select_closes: a select intent becomes select followed by set open?
 * false. */
const close = defref(
  "select/close",
  (d: { readonly $open: Path }) =>
    (path: unknown, value: unknown): readonly unknown[] => [
      ["select", path, value],
      ["set", d.$open, false],
    ],
);

export const selectRefs: RefMap = { ...negate.refs, ...close.refs };

/** The select effect (select_sets_value): it sets the selected path to
 * the value, so applying it is a set. */
export const selectEffects: EffectMap = {
  select: (_ctx, path, value) => [["set", path as Path, value]],
};

// The header shows the label of the first option whose value equals
// selected, and a muted no selection text when none matches or selected
// is nil (header_label).
function headerNode(selected: unknown, options: Options): Elem {
  const match = options.find(([value]) => value === selected);
  if (match !== undefined) return labelNode(match[1]);
  return withColor(ambientColor("muted"), labelNode(NO_SELECTION));
}

// The dropdown: header always; the list is part of the view only when
// open? is true (list_when_open). The select intent from the list is
// intercepted and expanded to select followed by set open? false
// (select_closes).
export const dropdown = defineComponent(
  "dropdown",
  [{ keys: ["selected", "options", "open?", "touch"] }],
  (props: Props) => {
    const selected = props["selected"];
    const options = props["options"] as Options;
    const touch = props["touch"] === true;
    const open = props["open?"] === true;
    const $selected = props["$selected"] as Path;
    const $open = props["$open?"] as Path;

    // a pointer down on the header returns the effect that updates
    // open? with logical not (header_toggles)
    const header = on("mouse-down", [["update", $open, negate()]], headerNode(selected, options));

    // the open body is the header then the list: the list renders through
    // the recursive_components path and the resolved tree is wrapped in
    // the translate that keeps it below the header (bare sequence
    // children share the origin). The header node's height is its
    // label's measured height.
    const body: Elem = open
      ? [
          header,
          translate(
            0,
            height(header) + HEADER_GAP,
            render(
              call(
                dropdownList,
                {
                  selected,
                  options,
                  $selected,
                  touch,
                  extra: props["extra"],
                  $extra: props["$extra"],
                },
                {
                  extra: props["extra"] as Record<string, unknown>,
                  $extra: props["$extra"] as Path,
                  context: props["context"],
                  $context: props["$context"] as Path,
                },
              ),
            ) as Elem,
          ),
        ]
      : header;
    return onPairs([["select", close({ $open })]], body);
  },
);
