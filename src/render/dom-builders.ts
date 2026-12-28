/**
 * Purpose: the DOM backend's builder registry — one builder per drawable
 *   type, the table the dom backend's build walk dispatches through.
 * Responsibilities: DOM_BUILDERS names every node type a builder paints;
 *   keyed has none (the backend unwraps the wrapper before the lookup),
 *   and handler/handlers/bubble/wrap draw their children.
 * Rationale: extracted from dom.ts (the painter-table split, the
 *   dom-painters*.ts pattern) so the backend module stays within its
 *   file budget; the painters themselves live in dom-painters*.ts and
 *   every emission is absolutely positioned at its containing origin
 *   so the DOM composites like the canvas backend.
 */

import type { Node } from "../views/model.ts";
import { buildCanvasLayer, buildCheckbox, buildImage } from "./dom-painters-leaf.ts";
import { buildArc, buildPath } from "./dom-painters-svg.ts";
import { buildRotate, buildScale, buildScissor } from "./dom-painters-transform.ts";
import {
  buildButton,
  buildChildrenOf,
  buildLabel,
  buildRectangle,
  buildTextCursor,
  buildTextSelection,
  buildTranslate,
  buildWithStyle,
  buildWrapperWithColor,
  buildWrapperWithStrokeWidth,
  type DomPainter,
} from "./dom-painters.ts";

/** One builder per drawable type. */
export const DOM_BUILDERS: Readonly<Record<string, DomPainter>> = {
  label: buildLabel,
  button: buildButton,
  rectangle: buildRectangle,
  "rounded-rectangle": buildRectangle,
  translate: buildTranslate,
  spacer: () => {},
  rotate: buildRotate,
  scale: buildScale,
  scissor: buildScissor,
  checkbox: buildCheckbox,
  "with-color": buildWrapperWithColor,
  "with-style": buildWithStyle,
  "with-stroke-width": buildWrapperWithStrokeWidth,
  handler: buildChildrenOf,
  handlers: buildChildrenOf,
  bubble: buildChildrenOf,
  wrap: buildChildrenOf,
  "text-selection": buildTextSelection,
  "text-cursor": buildTextCursor,
  image: buildImage,
  "canvas-layer": buildCanvasLayer,
  arc: buildArc,
  path: buildPath,
  // keyed is unwrapped before the lookup, so it has no builder
} satisfies Record<Exclude<Node["type"], "keyed">, DomPainter>;
