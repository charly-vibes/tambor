// Purpose: the virtual-list component — a fixed-row-height list that
//   draws only the window of rows intersecting the viewport
//   (components.virtual_list), composed over the scrollview assembly
//   for clipping, wheel scrolling and the scrollbar.
// Responsibilities: the virtual-list component with props count, row
//   height, gap, overscan, scroll-bounds, offset (default [0, 0]), row
//   (the per-index row renderer) and $offset; the view assembly — the
//   window's rows placed at their arithmetic offsets inside the
//   scrollview body (an extent-sized spacer carries the scroll range),
//   and the summary record the windowed state derives from.
// Rationale: openspec/specs/components-virtual_list/spec.md is the design
//   authority. The window math lives in geometry.ts (pure function of
//   the summaries plus the viewport bounds — no DOM measuring,
//   offsets_arithmetic). The component holds no state of its own: the
//   app owns count and offset (plain summaries — count_summary_state),
//   and rows are pulled per index through the row renderer exactly for
//   the drawn window (drawn_window_only), so a 10k-row list draws ~20
//   rows per op. Scrolling and the scroll range reuse the scrollview's
//   tested machinery (the gates, the scrollbars) with the
//   total set to [viewport width, content extent].

import {
  translate,
  spacer,
  type Elem,
  type Vec2,
} from "../../views/model.ts";
import type { Path } from "../../effects/paths.ts";
import {
  defineComponent,
  type Component,
  type Props,
} from "../../model/component.ts";
import { gated } from "../scrollview/gates.ts";
import { verticalScrollbar } from "../scrollview/scrollbar.ts";
import { rowOffset, windowSummary } from "./geometry.ts";

// The window's rows: the row renderer pulled per index exactly for the
// drawn window, each row translated to its arithmetic offset
// (drawn_window_only, offsets_arithmetic).
function windowRows(
  row: (index: number) => Elem,
  summary: { readonly first: number; readonly last: number },
  rowHeight: number,
  gap: number,
): readonly Elem[] {
  const rows: Elem[] = [];
  for (let i = summary.first; i < summary.last; i++) {
    rows.push(translate(0, rowOffset(i, rowHeight, gap), row(i)));
  }
  return rows;
}

// The vertical scrollbar drawn when the extent exceeds the viewport
// (the scrollview bars rule over the content extent).
function scrollbarBars(
  summary: { readonly extent: number },
  viewport: Vec2,
  offset: Vec2,
  $offset: Path,
): readonly Elem[] {
  if (summary.extent <= viewport[1]) return [];
  return [
    verticalScrollbar({
      offset,
      total: [viewport[0], summary.extent],
      viewport,
      $offset,
    }),
  ];
}

// The virtual-list's view: the window's rows at their arithmetic
// offsets under the scrollview clip, plus the vertical scrollbar when
// the extent exceeds the viewport. The stored offset is used as-is.
export function virtualListView(props: Props): readonly Elem[] {
  const offset = (props["offset"] as Vec2 | undefined) ?? [0, 0];
  const viewport = props["scroll-bounds"] as Vec2;
  const count = props["count"] as number;
  const rowHeight = props["row-height"] as number;
  const gap = (props["gap"] as number | undefined) ?? 0;
  const overscan = (props["overscan"] as number | undefined) ?? 0;
  const row = props["row"] as ((index: number) => Elem) | undefined;
  const $offset = props["$offset"] as Path;

  const summary = windowSummary(count, rowHeight, gap, offset[1], viewport[1], overscan);
  if (row === undefined) return [];
  // the extent-sized spacer carries the scroll range so the scrollview
  // assembly's range formula computes over the whole content
  const body: Elem = [
    ...windowRows(row, summary, rowHeight, gap),
    spacer(viewport[0], summary.extent),
  ];
  const content = gated(
    { viewport, offset, total: [viewport[0], summary.extent], $offset },
    body,
  );
  return [content, ...scrollbarBars(summary, viewport, offset, $offset)];
}

// The virtual-list component: offset defaults to [0, 0].
export const virtualList: Component = defineComponent(
  "virtual_list",
  [
    {
      keys: ["count", "row-height", "gap", "overscan", "scroll-bounds", "offset", "row"],
      defaults: { offset: [0, 0], gap: 0, overscan: 0 },
    },
  ],
  (props) => virtualListView(props),
);
