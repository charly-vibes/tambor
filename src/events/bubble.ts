// Purpose: tambor's event bubble layer — intent interception, on-bubble
//   nodes, wrap-on middleware and multi-pair on (event.bubble spec).
// Responsibilities: the on-bubble node (its function receives the whole
//   child intent list and its return replaces it), wrap-on middleware
//   (the handler receives the default handler first) and the multi-pair
//   on constructor that nests single-pair nodes. The node types are
//   members of the views union.
// Rationale: openspec/specs/event-bubble/spec.md is the design authority — a custom
//   on type replaces descendant intents of that type
//   (intercept_by_type), on-bubble receives the whole intent list of
//   its children and its return value replaces it (on_bubble_raw),
//   wrap-on handlers receive the default handler as their first
//   argument (wrap_on_middleware), the first wrap-on pair is outermost
//   (wrap_on_ordering), and on with several pairs equals nesting the
//   single-pair forms (on_multi_pairs).

import {
  on,
  type BubbleNode,
  type Elem,
  type Handler,
  type WrapNode,
} from "../views/model.ts";

// The bubble/wrap node types and the intent types are members of the
// views union and live there (one name per concept,
// consolidate-public-surface): this module exports only its own
// functions. Every node's bubble is identity by default; an on-bubble
// node carries its own (bubble_after_children, on_bubble_raw).
export function onBubble(bubble: BubbleNode["bubble"], ...drawables: readonly Elem[]): BubbleNode {
  return freeze({ type: "bubble", bubble, drawables });
}

type Pair = readonly [string, Handler];

// on accepts several event and handler pairs followed by one body and
// is equivalent to nesting the single-pair forms (on_multi_pairs); the
// first pair is outermost.
export function onPairs(pairs: readonly Pair[], body: Elem): Elem {
  return pairs.reduceRight<Elem>((acc, [type, handler]) => on(type, handler, acc), body);
}

// wrap-on with several pairs: the first pair is outermost
// (wrap_on_ordering), so the pairs nest around the body.
export function wrapOn(
  pairs: readonly (readonly [string, WrapNode["handler"]])[],
  body: Elem,
): WrapNode {
  return pairs.reduceRight<Elem>(
    (acc, [type, handler]) => freeze({ type: "wrap", eventType: type, handler, drawables: [acc] }),
    body,
  ) as WrapNode;
}

// Local deep freeze — same discipline as the view-model nodes.
function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      freeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}
