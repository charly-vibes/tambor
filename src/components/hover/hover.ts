// Purpose: the hover machinery of the basic components — on-hover,
//   on-mouse-out, button and checkbox (components.hover spec).
// Responsibilities: onHover wraps a body in the enter/leave machinery
//   whose hover? flag lives in the component's extra scratch, addressed
//   and edited through the prop's path; onMouseOut adds the mouse-out
//   callback intents on leave; button is an on-hover wrapper around a
//   ui button carrying the hover flag, drawn with a light gray rounded
//   fill behind its border while hovered; checkbox is a pointer-down
//   toggle over the ui checkbox; hoverEffects holds the toggle effect,
//   which updates its path with logical not. The wrapper's handlers are
//   the hover/enter and hover/leave refs of hoverRefs.
// Rationale: openspec/specs/components-hover/spec.md is the design authority.
//   Entering sets hover? on a mouse-move over the body (hover_enter),
//   returning set-true followed by the child intents (mouse_out_callback);
//   leaving is detected by a global mouse-move (which is why the wrapper
//   always reports has-mouse-move-global) whose bound check is inclusive
//   at the upper edge (x > w, not >=) — hover_leave. A global move
//   inside the box returns only the child intents (hover_stays_inside).
//   The ui button fires on mouse-down inside its bounds and nothing on
//   mouse-up (event.model button_fires_on_down); the plain ui checkbox
//   draws state but handles no events (checkbox_view_only). No behavior
//   beyond the corpus.

import {
  call,
  defineComponent,
  type CallSite,
  type ComponentCall,
  type Props,
} from "../../model/component.ts";
import {
  bounds,
  button as uiButton,
  checkbox as uiCheckbox,
  on,
  roundedRectangle,
  withColor,
  withStyle,
  type ButtonNode,
  type Color,
  type Elem,
  type Handler,
  type Vec2,
} from "../../views/model.ts";
import type { TamborEvent } from "../../events/event.ts";
import { defref, type RefEnv, type RefMap } from "../../refs.ts";
import type { IntentList } from "../../events/bubble.ts";
import type { EffectMap } from "../../effects/dispatch.ts";
import type { Path } from "../../effects/paths.ts";

// Hover is stored as a hover? prop, so it lives in the component's
// extra state and is edited through paths like any other state.
const HOVER_KEY = "hover?";

export interface HoverOptions {
  /** binds the wrapper's extra scratch at an explicit call site */
  readonly callsite?: CallSite;
  /** on-mouse-out: intents appended after the set-false on leave */
  readonly onMouseOut?: () => IntentList;
}

// on-hover: the wrapper component. Its declared hover? prop reads the
// flag from the extra scratch and its path edits it there. Each wrapper
// defines its own component because the body differs per call site: the
// render cache is keyed by component identity (component.model
// render_cached), so wrappers never share an entry.
export function onHover(
  body: (props: Props) => Elem,
  opts: HoverOptions = {},
): ComponentCall {
  const comp = defineComponent("on-hover", [{ keys: [HOVER_KEY] }], (props) =>
    hoverNodes(props, body, opts.onMouseOut),
  );
  return call(comp, {}, opts.callsite);
}

// on-mouse-out: on-hover plus the mouse-out callback intents on leave
// (mouse_out_callback); on enter the behavior is unchanged.
export function onMouseOut(
  body: (props: Props) => Elem,
  onLeave: () => IntentList,
  opts: Omit<HoverOptions, "onMouseOut"> = {},
): ComponentCall {
  return onHover(body, { ...opts, onMouseOut: onLeave });
}

/** Entering: the child intents under the same move, preceded by the
 * set-true effect while not yet hovered (hover_enter,
 * mouse_out_callback). */
const enter = defref(
  "hover/enter",
  (d: { readonly $hover: Path; readonly hovered: boolean }, env: RefEnv) =>
    (_pos: Vec2, event?: TamborEvent): IntentList => {
      const child = env.inner() as IntentList;
      if (d.hovered || !isMousePointer(event)) return child;
      return ([["set", d.$hover, true]] as IntentList).concat(child);
    },
);

interface Box {
  readonly $hover: Path;
  readonly w: number;
  readonly h: number;
}

/** Leaving: a global mouse-move outside the bounds — x < 0, x > w,
 * y < 0 or y > h, inclusive at the upper edge (x > w, not >=)
 * (hover_leave). Inside the box only the child intents flow
 * (hover_stays_inside). */
function left(d: Box, pos: Vec2, event?: TamborEvent): IntentList {
  const outside = pos[0] < 0 || pos[0] > d.w || pos[1] < 0 || pos[1] > d.h;
  return outside && isMousePointer(event) ? [["set", d.$hover, false]] : [];
}

const leave = defref("hover/leave", (d: Box) => (pos: Vec2, event?: TamborEvent) => left(d, pos, event));

export const hoverRefs: RefMap = { ...enter.refs, ...leave.refs };

// The wrapper's view: an on-mouse-move node for entering (terminal, so
// the handler collects the child intents itself) nested in an
// on-mouse-move-global node for leaving, whose handler is appended
// after the child intents (event.model global_move_all).
function hoverNodes(
  props: Props,
  body: (props: Props) => Elem,
  onMouseOut?: () => IntentList,
): Elem {
  const hovered = props[HOVER_KEY] === true;
  const $hover = props[`$${HOVER_KEY}`] as Path;
  const bodyElem = body(props);
  const [w, h] = bounds(bodyElem);

  const entering = on("mouse-move", enter({ $hover, hovered }), bodyElem);
  // when hover? is false leaving adds nothing
  if (!hovered) return on("mouse-move-global", [], entering);
  const box: Box = { $hover, w, h };
  if (onMouseOut === undefined) return on("mouse-move-global", leave(box), entering);
  // a caller's mouse-out closure follows the set-false; that view holds
  // the caller's function, so it is not portable
  const withCallback = (...args: readonly unknown[]): IntentList => {
    const out = left(box, args[0] as Vec2, args[1] as TamborEvent | undefined);
    return out.length > 0 ? out.concat(onMouseOut()) : out;
  };
  return on("mouse-move-global", withCallback, entering);
}

// Hover effects are produced only for pointerType mouse
// (touch_no_hover): a non-mouse pointer event drives neither enter nor
// leave. No event argument at all (a legacy 1-arg caller) counts as
// mouse — the delivery rule is additive.
function isMousePointer(event: unknown): boolean {
  const ev = event as TamborEvent | undefined;
  return ev === undefined || ev.pointerType === "mouse";
}

// The light gray of the hovered button fill (button_hover_visual) —
// the corpus's light gray (components.select row_visuals).
const BUTTON_FILL: Color = [0.976, 0.976, 0.976];
const BUTTON_RADIUS = 5;

// The basic button: an on-hover wrapper around a ui button with text,
// on-click and the hover flag (button_component); a hovered button
// draws a light gray rounded fill behind its border
// (button_hover_visual).
export function button(
  text: string,
  onClick?: Handler,
  callsite?: CallSite,
): ComponentCall {
  const opts: HoverOptions = callsite !== undefined ? { callsite } : {};
  return onHover((props) => {
    const hovered = props[HOVER_KEY] === true;
    const ui = buttonNode(text, hovered, onClick);
    if (!hovered) return ui;
    const [w, h] = bounds(ui);
    const fill = withStyle(
      "fill",
      withColor(BUTTON_FILL, roundedRectangle(w, h, BUTTON_RADIUS)),
    );
    // behind its border: the fill is drawn before the ui button
    return [fill, ui];
  }, opts);
}

// A ui button carrying the hover flag (ButtonNode.hover of the landed
// view model), frozen like every constructed node (immutable_nodes).
function buttonNode(text: string, hover: boolean, onClick?: Handler): ButtonNode {
  return Object.freeze({ ...uiButton(text, onClick), hover });
}

// The basic checkbox: a pointer down returns exactly the toggle effect
// carrying its checked path (checkbox_toggle), drawn over the ui
// checkbox which itself handles no events (checkbox_view_only).
const checkboxComp = defineComponent("checkbox", [{ keys: ["checked"] }], (props) =>
  on("mouse-down", [["toggle", props["$checked"] as Path]], uiCheckbox(props["checked"] as boolean)),
);

export interface CheckboxProps {
  readonly checked?: boolean;
  /** the checked path the toggle effect carries */
  readonly $checked: Path;
}

export function checkbox(props: CheckboxProps): ComponentCall {
  return call(checkboxComp, props as unknown as Record<string, unknown>);
}

/** toggle updates its path with logical not (checkbox_toggle), by
 * returning that update (effect.dispatch compose_via_dispatch). */
export const hoverEffects: EffectMap = {
  toggle: (_ctx, ...args: unknown[]) => [["update", args[0] as Path, (b: unknown) => !b]],
};
