// Purpose: tambor's event router — hit-testing and delivery of input
//   events through view trees (event.model spec).
// Responsibilities: dispatch(view, event, profile) — pure, returns the
//   intents produced by the matching descendants under the delivery rule
//   of the event type — plus the capability queries (has-key-press,
//   has-key-event, has-mouse-move-global).
// Rationale: openspec/specs/event-model/spec.md is the design authority. Pointer
//   events (mouse-down, mouse-up, mouse-move, scroll, drop) are
//   first-match-wins: children are tried last to first and the first
//   non-empty intent list stops the search (pointer_first_match).
//   Key-press, key-event, clipboard and mouse-enter-global events
//   concatenate the intents of all children in order (key_concat).
//   mouse-move-global is delivered to every descendant with the offset
//   adjusted by each origin (global_move_all). Hit-testing is
//   half-open: 0 <= local x < width and the same on y
//   (hit_half_open). Descending through a transform wrapper maps the
//   event position into the child frame (coords_translated), scissor
//   clips pointer events to its rect (scissor_clips_pointer) and keyed
//   is transparent (keyed_transparent). A handler may be a closure, a
//   constant list or a ref resolved in the app's registry as the event
//   is routed (Handlers may be data). An on-mouse-down node
//   calls its handler terminally on a matching down and forwards other
//   pointer events to its children (down_handler_terminal,
//   up_handler_descends). After the child results are collected the
//   node applies its bubble function once, default identity
//   (bubble_after_children). A button returns its on-click result on a
//   mouse-down inside bounds and nothing on mouse-up
//   (button_fires_on_down). The wire table and leaf set cover the closed
//   node union (router_exhaustive). Everything is pure (event_pure).

import {
  bounds,
  children,
  isGroup,
  type ButtonNode,
  type Elem,
  type HandlerNode,
  type HandlersNode,
  type KeyedDraw,
  type Node,
  type TranslateNode,
  type Vec2,
  type WithColorNode,
  type WithStrokeWidthNode,
  type WithStyleNode,
} from "../views/model.ts";
import { handlerFor } from "../views/nodes.ts";
import { own } from "../views/own.ts";
import { fnOf, type AnyFn, type RefHost } from "../refs.ts";
import type { RotateNode, ScaleNode, ScissorNode } from "../views/transforms.ts";
import { insideClip, intoFrame, type TransformNode } from "./frames.ts";
import { dispatchPointerGroup } from "./group-index.ts";
import type { BubbleNode, Intent, IntentList, WrapNode } from "../views/model.ts";
import type { TamborEvent } from "./event.ts";

// Delivery-rule families of openspec/specs/event-model/spec.md.
const POINTER_KINDS: readonly string[] = [
  "mouse-down",
  "mouse-up",
  "mouse-move",
  "scroll",
  "drop",
];
const CONCAT_KINDS: readonly string[] = [
  "key-press",
  "key-event",
  "clipboard",
  "mouse-enter-global",
];
const GLOBAL_MOVE_KIND = "mouse-move-global";

// The input event kinds with corpus-defined delivery rules; any other
// handler type is a custom intent interceptor (event.bubble).
const INPUT_KINDS: readonly string[] = [...POINTER_KINDS, ...CONCAT_KINDS, GLOBAL_MOVE_KIND];

function isPointerKind(type: string): boolean {
  return POINTER_KINDS.includes(type);
}

function isInputKind(type: string): boolean {
  return INPUT_KINDS.includes(type);
}

/** The recursive delivery of one profile; wires receive it to descend. */
type Walk = ((elem: Elem, event: TamborEvent) => IntentList) & { readonly refs?: RefHost | undefined };
type Wire = (walk: Walk, elem: Node, event: TamborEvent) => IntentList;

/** effects' Profile, restated: events sits beside effects, not above it. */
export type RouterProfile = "strict" | "membrane";

/** Node types that can hold no child, so only these may be declared leaves. */
type Childless = Exclude<
  Node,
  { readonly drawable: unknown } | { readonly drawables: unknown }
>["type"];

/** The nodes that produce no intents. */
const LEAVES = {
  "label": true,
  "rectangle": true,
  "rounded-rectangle": true,
  "path": true,
  "spacer": true,
  "text-selection": true,
  "text-cursor": true,
  "image": true,
  "canvas-layer": true,
  "arc": true,
} satisfies Partial<Record<Childless, true>>;

export type LeafTag = keyof typeof LEAVES;
/** Every other node type needs a wire. */
export type WrapperTag = Exclude<Node["type"], LeafTag>;
export type WireTable = Record<WrapperTag, Wire>;

/**
 * dispatch(view, event) returns the list of intents produced by the
 * matching descendants (event.model). Pure: it never mutates the tree
 * or the event (event_pure). A tag outside the node union throws under
 * "strict" and is logged and skipped under "membrane".
 */
export function dispatch(
  elem: Elem,
  event: TamborEvent,
  profile: RouterProfile = "strict",
  refs?: RefHost,
): IntentList {
  return (refs === undefined ? WALKS[profile] : router(profile, refs))(elem, event);
}

/**
 * What a tag outside the node union does: thrown under "strict", logged
 * and skipped (no intents) under "membrane".
 */
export function rejectTag(tag: string, profile: RouterProfile): IntentList {
  if (profile === "strict") throw new Error(`unknown node type: ${tag}`);
  console.log(`unknown node type skipped: ${tag}`);
  return [];
}

function router(profile: RouterProfile, refs?: RefHost): Walk {
  const walk: Walk = Object.assign((elem: Elem, event: TamborEvent): IntentList => {
    if (elem == null) return [];
    if (isGroup(elem)) return dispatchGroup(walk, elem, event);
    const tag: string = elem.type;
    const wire = own(WIRES, tag);
    if (wire !== undefined) return wire(walk, elem, event);
    return Object.hasOwn(LEAVES, tag) ? [] : rejectTag(tag, profile);
  }, { refs });
  return walk;
}

const WALKS = {
  strict: router("strict"),
  membrane: router("membrane"),
} satisfies Record<RouterProfile, Walk>;

/** The event as the children of a transform wrapper see it (coords_translated). */
function framed(node: TransformNode, event: TamborEvent): TamborEvent {
  return event.pos ? { ...event, pos: intoFrame(node, event.pos) } : event;
}

function wireTranslate(walk: Walk, elem: Node, event: TamborEvent): IntentList {
  const node = elem as TranslateNode;
  return walk(node.drawable, framed(node, event));
}

/** Scale and rotate. */
function wireTransform(walk: Walk, elem: Node, event: TamborEvent): IntentList {
  const node = elem as ScaleNode | RotateNode;
  return dispatchGroup(walk, node.drawables as readonly Elem[], framed(node, event));
}

/**
 * Scissor drops the pointer events outside its rect (half-open); key,
 * clipboard and global events pass (scissor_clips_pointer).
 */
function wireScissor(walk: Walk, elem: Node, event: TamborEvent): IntentList {
  const node = elem as ScissorNode;
  if (isPointerKind(event.type) && !insideClip(node, event.pos ?? [0, 0])) return [];
  return dispatchGroup(walk, node.drawables as readonly Elem[], event);
}

function wireDrawables(walk: Walk, elem: Node, event: TamborEvent): IntentList {
  const node = elem as WithColorNode | WithStyleNode | WithStrokeWidthNode;
  return dispatchGroup(walk, node.drawables, event);
}

function wireBubble(walk: Walk, elem: Node, event: TamborEvent): IntentList {
  // after the child results are collected the node applies its
  // bubble function once (bubble_after_children, on_bubble_raw)
  const node = elem as BubbleNode;
  const below = dispatchGroup(walk, node.drawables, event);
  return asIntents(fnOf(node.bubble, walk.refs, () => below)(below));
}

/** A node's handler ready to call: a closure as it is, so it costs
 * nothing; a list or a ref through fnOf, which may ask for the body's
 * own answer to this event. */
function bound(walk: Walk, handler: unknown, body: readonly Elem[], event: TamborEvent): AnyFn {
  if (typeof handler === "function") return handler as AnyFn;
  return fnOf(handler, walk.refs, () => dispatchGroup(walk, body, event));
}

const WIRES: Readonly<Record<string, Wire>> = {
  "translate": wireTranslate,
  "scale": wireTransform,
  "rotate": wireTransform,
  "scissor": wireScissor,
  // the key is renderer metadata (keyed_transparent)
  "keyed": (walk, elem, event) => walk((elem as KeyedDraw).drawables[0] as Elem, event),
  "with-color": wireDrawables,
  "with-style": wireDrawables,
  "with-stroke-width": wireDrawables,
  // the checkbox draw (its only child) is traversed like any group
  "checkbox": (walk, elem, event) => dispatchGroup(walk, children(elem), event),
  "handler": (walk, elem, event) => dispatchHandler(walk, elem as HandlerNode, event),
  "handlers": (walk, elem, event) => dispatchShared(walk, elem as HandlersNode, event),
  "button": (walk, elem, event) => dispatchButton(walk, elem as ButtonNode, event),
  "bubble": wireBubble,
  "wrap": (walk, elem, event) => dispatchWrap(walk, elem as WrapNode, event),
} satisfies WireTable;

// Group delivery under the rule of the event type: pointer kinds try
// children last to first and stop at the first non-empty list
// (pointer_first_match); concat and global kinds visit every child in
// order and concatenate (key_concat, global_move_all). The pointer
// branch is served by the spatial group index above its threshold
// (pointer_group_index, tambor-54j.3 Phase 4) — the indexed seam lives
// in group-index.ts, byte-identical to the reverse walk.
function dispatchGroup(walk: Walk, elems: readonly Elem[], event: TamborEvent): IntentList {
  if (isPointerKind(event.type)) return dispatchPointerGroup(elems, event, walk);
  const out: Intent[] = [];
  for (const elem of elems) out.push(...walk(elem, event));
  return out;
}

// Hit-testing is half-open: 0 <= x < width and 0 <= y < height, so the
// right and bottom edges are exclusive (hit_half_open). The position
// is already node-local — every transform on the way down mapped it
// (coords_translated, local_pos_passed).
function insideBounds(elem: Elem, pos: Vec2): boolean {
  const [w, h] = bounds(elem);
  return pos[0] >= 0 && pos[0] < w && pos[1] >= 0 && pos[1] < h;
}

// Handler nodes deliver under the rule of their event type. A matching
// pointer event is terminal: the handler fires inside bounds and the
// children are not consulted for that event (down_handler_terminal). A
// mismatched pointer event forwards to the children in reverse order
// behind the node's own bounds gate (up_handler_descends). Key, key-
// event, clipboard and mouse-enter-global events visit every child in
// order, concatenate the results, and append the node's own handler on
// a match (key_concat). mouse-move-global visits every descendant with
// the position minus each origin (global_move_all).
function dispatchHandler(walk: Walk, node: HandlerNode, event: TamborEvent): IntentList {
  const kind = node.eventType;
  if (!isInputKind(kind)) {
    // a custom type is an intent interceptor (event.bubble): the
    // children dispatch under the event's own rule, then every
    // descendant intent whose first element equals the type is replaced
    // by the handler applied to the remaining elements, spliced in
    // place (intercept_by_type, intercept_args_spread,
    // intercept_may_expand, intercept_builtin_effects)
    return intercept(walk, dispatchGroup(walk, node.drawables, event), node);
  }
  if (event.type === kind) {
    if (isPointerKind(kind)) {
      const pos = event.pos ?? [0, 0];
      if (!insideBounds(node, pos)) return [];
      // pointer handlers receive the local position, then the event object
      // (local_pos_passed; an additive extension of T2 delivery: hover's
      // touch_no_hover needs the pointerType at the handler)
      return asIntents(bound(walk, node.handler, node.drawables, event)(pos, event));
    }
    // concat and global kinds: children first, then the node's handler; the
    // global move handler also receives the event object (same extension)
    const res: Intent[] = [...dispatchGroup(walk, node.drawables, event)];
    const args =
      kind === GLOBAL_MOVE_KIND ? [...handlerArgs(event), event] : handlerArgs(event);
    res.push(...asIntents(bound(walk, node.handler, node.drawables, event)(...args)));
    return res;
  }
  return forward(walk, node, event);
}

function dispatchShared(walk: Walk, node: HandlersNode, event: TamborEvent): IntentList {
  const one = handlerFor(node, event.type);
  return one === undefined ? forward(walk, node, event) : dispatchHandler(walk, one, event);
}

// A mismatched pointer kind is gated by the node's bounds (up_handler_descends).
function forward(walk: Walk, node: HandlerNode | HandlersNode, event: TamborEvent): IntentList {
  if (isPointerKind(event.type) && !insideBounds(node, event.pos ?? [0, 0])) return [];
  return dispatchGroup(walk, node.drawables, event);
}

// A ui button returns its on-click result on a mouse-down inside its
// bounds and nothing on mouse-up (button_fires_on_down).
function dispatchButton(walk: Walk, node: ButtonNode, event: TamborEvent): IntentList {
  if (event.type !== "mouse-down" || !node.onClick) return [];
  const pos = event.pos ?? [0, 0];
  if (!insideBounds(node, pos)) return [];
  return asIntents(fnOf(node.onClick, walk.refs)(pos));
}

// Replace every descendant intent whose first element equals type with
// fn applied to the remaining elements; intents of any other type pass
// through unchanged and keep their relative order (intercept_by_type,
// other_intents_pass). Nested interceptors apply from the innermost to
// the outermost as the intents bubble up (innermost_first) — recursion
// already rewrites the child results before the outer node sees them.
function intercept(walk: Walk, intents: IntentList, node: HandlerNode): IntentList {
  const out: Intent[] = [];
  let fn: AnyFn | undefined;
  for (const intent of intents) {
    if (Array.isArray(intent) && intent[0] === node.eventType) {
      fn ??= fnOf(node.handler, walk.refs, () => intents);
      out.push(...asIntents(fn(...intent.slice(1))));
    } else {
      out.push(intent);
    }
  }
  return out;
}

// Wrap-on middleware: on a matching event the handler receives the
// default handler — the dispatch of the wrapped body under the same
// event — as its first argument and may call it, change its output, or
// skip it (wrap_on_middleware). Any other event dispatches the body
// unchanged.
function dispatchWrap(walk: Walk, node: WrapNode, event: TamborEvent): IntentList {
  if (event.type === node.eventType) {
    const defaultHandler = (..._args: readonly unknown[]) =>
      dispatchGroup(walk, node.drawables, event);
    const handler = fnOf(node.handler, walk.refs, defaultHandler);
    return asIntents(handler(defaultHandler, ...handlerArgs(event)));
  }
  return dispatchGroup(walk, node.drawables, event);
}

// Handler argument convention: pointer handlers receive the position
// relative to their own node origin (local_pos_passed); key handlers
// receive the key and (tambor-hyw) the pressed modifiers, so a
// ctrl/meta combo reaches components as a distinct event; clipboard
// handlers the data. Scroll wrap handlers
// additionally receive the event object so the scrollview's wheel rules
// can read the delta the input surface transported on it (the delta
// transport components-scrollview's header delegates to the
// integration) — the same additive extension the pointer handlers'
// second argument follows.
function handlerArgs(event: TamborEvent): readonly unknown[] {
  switch (event.type) {
    case "key-press":
    case "key-event":
      return [event.key, event.mods ?? []];
    case "clipboard":
      return [event.data];
    case "scroll":
      return [event.pos ?? [0, 0], event];
    default:
      // mouse-enter-global and mouse-move-global handlers receive the
      // (already origin-adjusted) position
      return [event.pos ?? [0, 0]];
  }
}

// Handlers return a list of intents or nil (raw mode returns nil and
// still triggers a repaint); nil normalises to the empty list.
function asIntents(result: unknown): IntentList {
  if (result == null) return [];
  return result as IntentList;
}

/**
 * has-key-press, has-key-event and has-mouse-move-global are true when
 * the node or any descendant handles that event, so a backend can skip
 * delivery (capability_queries). Only handler and wrap nodes carry an
 * eventType, and every wrapper but translate holds `drawables`.
 */
function hasHandler(elem: Elem, kind: string): boolean {
  if (elem == null) return false;
  if (isGroup(elem)) return elem.some((child) => hasHandler(child, kind));
  if ((elem.type === "handler" || elem.type === "wrap") && elem.eventType === kind) return true;
  if (elem.type === "handlers" && Object.hasOwn(elem.handlers, kind)) return true;
  if (elem.type === "translate") return hasHandler(elem.drawable, kind);
  return "drawables" in elem && elem.drawables.some((child) => hasHandler(child as Elem, kind));
}

export function hasKeyPress(elem: Elem): boolean {
  return hasHandler(elem, "key-press");
}

export function hasKeyEvent(elem: Elem): boolean {
  return hasHandler(elem, "key-event");
}

export function hasMouseMoveGlobal(elem: Elem): boolean {
  return hasHandler(elem, "mouse-move-global");
}
