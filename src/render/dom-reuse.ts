// Purpose: the per-child identity reuse machinery of the real-DOM
//   painters (add-runtime-invalidation tasks 3.5/3.6), extracted from
//   dom-painters.ts as a mechanical split (zero behavior change); the
//   pure keyed reconcile plan lives in reconcile.ts (mechanical split,
//   add-keyed-dom-reconciliation §1).
// Responsibilities: BuiltRange (one child's built elements and its
//   position in the parent's child list), buildChildWithReuse (the
//   splice-or-build decision per child), and the ReuseCtx contract a
//   build context satisfies to take part in reuse.
// Rationale: reusePrev is the PREVIOUS frame's Elem→range map —
//   undefined (or a miss, or an index mismatch, or an already-spliced
//   range) means build fresh; reuseNext records this frame's ranges
//   and becomes the next build's reusePrev. An unknown ChangeSet frame
//   passes reusePrev undefined: no subtree is reused for that frame
//   (the reuse key is Elem identity PLUS inherited paint context —
//   stale output impossible only under an equal context; a mismatch
//   rebuilds). An
//   identity match at the SAME child position splices the previous
//   frame's elements (appendChild moves them in the real-DOM host); a
//   miss builds fresh and records the range it appended.
//   Reorder/insert/remove shift positions, so the index check rebuilds
//   conservatively — no keyed matching. The map holds built ranges,
//   never commits.

import type { ElementLike } from "./domsim.ts";
import type { AnyDraw } from "../views/transforms.ts";
import { keyedInner } from "../views/nodes.ts";
import type { ChangeSet } from "../effects/dispatch.ts";
import { reconcile } from "./reconcile.ts";
import { paintOf, samePaint, type PaintContext } from "./dom-paint-context.ts";
// The pure keyed reconcile plan lives in reconcile.ts (mechanical
// split, zero behavior change); dom-painters re-exports the surface.

// The per-frame render hint (add-runtime-invalidation §3, internal —
// set by the spa mount before every wire draw, never a public API): the
// frame's ChangeSet, whether the lane overlay is absent, the lane
// pan/scroll offset, and the ambient scheme. A draw WITHOUT a hint (any
// non-mount draw path) is conservative: it never short-circuits and
// never reuses subtrees.
export interface FrameHint {
  readonly changes: ChangeSet;
  readonly overlayNull: boolean;
  readonly lane: readonly [number, number];
  readonly scheme: string;
}

// The reuse half of a build context: element construction and the
// recursive traversal, plus the per-frame reuse maps — and the keyed
// containers (add-keyed-dom-reconciliation §2): keyedPrev/keyedNext
// swap whole-structure per build alongside reusePrev/reuseNext, keyed
// by container index-path; keyedPath is the mutable
// index-path stack (pushed on entering the array build branch, popped
// on leaving) so a key never matches across containers.
export interface ReuseCtx {
  make(tag: string): ElementLike;
  build(view: AnyDraw, parent: ElementLike): void;
  reusePrev?: WeakMap<object, BuiltRange> | undefined;
  reuseNext: WeakMap<object, BuiltRange>;
  // Ranges already spliced this frame: a structurally shared Elem (the
  // same object in two positions) may only donate its elements once.
  reuseUsed: Set<BuiltRange>;
  // Keyed container records: the PREVIOUS frame's children per
  // container index-path (undefined under the reuse gate — an unknown
  // ChangeSet or hintless draw has no keyed records, exactly as it has
  // no reusePrev), and this frame's records for the swap.
  keyedPrev?: Map<string, KeyedRecord> | undefined;
  keyedNext: Map<string, KeyedRecord>;
  keyedPath: number[];
  // The inherited with-style mode (fill | stroke | stroke-and-fill) for
  // the node currently being built — the DOM counterpart of the canvas
  // painter's setStyle: with-color wrappers and bare rectangles read it
  // to decide background vs border (tambor-0rp textarea frame parity).
  style?: string | undefined;
  // The inherited stroke ink and width (canvas setStyle/setLineWidth
  // semantics): with-color and with-stroke-width thread these for the
  // subtree; the svg path/arc builders consume them (tambor-0rp round 3
  // — primitive_set parity: path and arc draw on EVERY backend).
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
  // The inherited text ink (canvas fillStyle semantics, tambor-2jz):
  // with-color threads it for the subtree; text spans (labels) consume
  // it as style.color — canvas paints text with the current fill color,
  // so selected-row blue, hover gray and gray no-selection text show on
  // the DOM backend too. It lives HERE so PaintContext can snapshot it
  // per fresh range (fix-reuse-paint-context).
  ink?: string | undefined;
  // the range being built (its nested ranges and boxes record it as owner)
  owner?: BuiltRange | undefined;
  // the box the last array build produced: a kept box is already in its
  // parent, so "what did this build append" cannot see it
  lastBox?: ElementLike | undefined;
  // containers a matching keyed path KEPT this frame (§5.1): the draw
  // swap removes the previous frame's top-level children except these
  keptContainers: Set<ElementLike>;
  /** set by readsHost: the frame holds pixels its view does not */
  live?: boolean;
}

// One keyed container's previous children (add-keyed-dom-reconciliation
// §2): the reconcile plan reads them against the next children. The
// key→prevIndex mapping lives inside reconcile's first-match-wins scan
// (a map would collapse duplicate keys, which degrade by scan order).
export interface KeyedRecord {
  readonly children: readonly AnyDraw[];
  // the container element this record built (§5.1): a matching path
  // REUSES the box, so keyed splices reorder within one parent —
  // re-parenting a focused element drops focus (Chrome), reordering
  // in place keeps it; undefined for sim-built records
  readonly box?: ElementLike;
  // the range this container was built inside (see canTake)
  readonly owner?: BuiltRange | undefined;
}

// One child's built elements: its child-list position, its elements
// (appendChild moves them on splice) and its paint context. The map
// holds built ranges, never commits.
export interface BuiltRange {
  readonly index: number;
  readonly paint: PaintContext;
  els: readonly ElementLike[];
  // the enclosing range at build time (see canTake)
  owner?: BuiltRange | undefined;
  // something inside was taken by another build: never splice this again
  torn?: boolean;
}

// A previous element may be taken only while the range around it has not
// itself been spliced whole this frame: taking it would tear a hole in
// output that is already placed.
function canTake(ctx: ReuseCtx, owner: BuiltRange | undefined): boolean {
  for (let o = owner; o !== undefined; o = o.owner)
    if (ctx.reuseUsed.has(o)) return false;
  return true;
}

// The converse: once something inside is taken, the ranges around it are
// incomplete and must rebuild instead of splicing.
function tear(owner: BuiltRange | undefined): void {
  for (let o = owner; o !== undefined && o.torn !== true; o = o.owner) o.torn = true;
}

/**
 * What is being built shows pixels the view does not hold (a named canvas
 * layer's), so an identical node may look different next time: neither
 * the ranges around it nor this frame may be reused.
 */
export function readsHost(ctx: ReuseCtx): void {
  tear(ctx.owner);
  ctx.live = true;
}

// Splice a previous range into the frame being built.
function take(ctx: ReuseCtx, range: BuiltRange, parent: ElementLike): void {
  tear(range.owner);
  for (const el of range.els) adoptOrAppend(parent, el);
  range.owner = ctx.owner;
  ctx.reuseUsed.add(range);
}

// The index-path scoping for keyed container records (the mutable stack
// under ReuseCtx.keyedPath): push one segment, run the build, pop it —
// a build must never leave its segment behind.
export function withKeyedSegment<T>(ctx: ReuseCtx, segment: number, build: () => T): T {
  ctx.keyedPath.push(segment);
  try {
    return build();
  } finally {
    ctx.keyedPath.pop();
  }
}

// Splice placement: appendChild MOVES an already-attached child (the
// move-mirror contract) — re-appending every spliced element every
// frame fires a childList mutation per element with no visual effect.
// The keyed container's placement pass (placeKeyedChildren's order
// pass) restores exact childList order with minimal moves afterward;
// in a fresh container (buildChildrenOf's new div) the parent check
// misses and the append runs as before. Hosts without a parentElement
// reading fall back to the append (always-move) behavior.
function adoptOrAppend(parent: ElementLike, el: ElementLike): void {
  const current = (el as { parentElement?: ElementLike | null }).parentElement;
  if (current === parent) return;
  parent.appendChild(el);
}

// Build one child of a sequence with per-child identity reuse
// (add-runtime-invalidation task 3.5) extended with keyed matching
// (add-keyed-dom-reconciliation §2): an identity match at the SAME
// child position splices the previous frame's elements (appendChild
// moves them in the real-DOM host); a keyed plan match (keyedPrevInner,
// resolved per container by the reconcile plan) splices the matched
// range REGARDLESS of position — the key locates, the Elem identity
// confirms, the inherited paint context equals the range's snapshot
// (samePaint), the range machinery is still M1's reusePrev/reuseUsed.
// Any keyed miss (no range, already donated, reuse gate closed) falls
// through to the positional/fresh rules — the renderer never throws on
// key bugs. The child builds and records its range under its INNER
// Elem (keyedInner): the keyed wrapper is fresh per call and never an
// identity signal.
export function buildChildWithReuse(
  ctx: ReuseCtx,
  child: AnyDraw,
  parent: ElementLike,
  index: number,
  keyedPrevInner?: AnyDraw,
): readonly ElementLike[] {
  const inner = keyedInner(child);
  if (keyedPrevInner !== undefined) {
    const keyed = spliceKeyed(ctx, keyedPrevInner, inner, parent);
    if (keyed !== undefined) return keyed.els;
  }
  const prev = splicePositional(ctx, child, inner, parent, index);
  if (prev !== undefined) return prev.els;
  // snapshot BEFORE the build threads ctx; child and inner keyed entries share the range
  const range: BuiltRange = { index, paint: paintOf(ctx), els: [], owner: ctx.owner };
  const start = parent.children.length;
  ctx.owner = range;
  ctx.build(child, parent);
  ctx.owner = range.owner;
  range.els = Array.isArray(child) ? [ctx.lastBox!] : parent.children.slice(start);
  recordRange(ctx, child, inner, range);
  return range.els;
}

// The positional splice: the previous frame's range for this exact child
// object at this same position, still whole and not yet donated. Returns
// undefined on any miss: the child builds fresh.
function splicePositional(
  ctx: ReuseCtx,
  child: AnyDraw,
  inner: AnyDraw,
  parent: ElementLike,
  index: number,
): BuiltRange | undefined {
  const prev = ctx.reusePrev?.get(child as object);
  if (prev === undefined || prev.index !== index || prev.torn === true ||
      ctx.reuseUsed.has(prev) || !canTake(ctx, prev.owner) || !samePaint(prev.paint, ctx))
    return undefined;
  take(ctx, prev, parent);
  ctx.reuseNext.set(inner as object, prev);
  return prev;
}

// Record a freshly built child's range: under the CHILD object (the
// exact children-array element the next frame's positional lookup
// uses) AND under the inner Elem for a keyed wrapper (the unwrap build
// path has no inner call to record it) — both point at the SAME range,
// so keyed lookups and positional lookups stay sound; the keyed splice
// path re-records under the inner Elem so the moved range stays
// reachable by key across frames.
function recordRange(
  ctx: ReuseCtx,
  child: AnyDraw,
  inner: AnyDraw,
  range: BuiltRange,
): void {
  if (child === null || typeof child !== "object") return;
  ctx.reuseNext.set(child as object, range);
  if (inner === null || typeof inner !== "object" || inner === (child as unknown))
    return;
  ctx.reuseNext.set(inner as object, range);
}

// The keyed splice attempt (add-keyed-dom-reconciliation §2): the
// plan's matched previous Elem donates its range when that range
// exists and is not already donated this frame — the key located, the
// Elem identity confirmed by the plan, the range machinery M1's
// (reusePrev/reuseUsed). Returns false on any miss (gate closed, range
// gone, donated): the child falls through to the positional/fresh
// rules — the renderer never throws on key bugs.
function spliceKeyed(
  ctx: ReuseCtx,
  keyedPrevInner: AnyDraw,
  inner: AnyDraw,
  parent: ElementLike,
): BuiltRange | undefined {
  if (ctx.reusePrev === undefined) return undefined;
  const keyed = ctx.reusePrev.get(keyedPrevInner as object);
  if (keyed === undefined || keyed.torn === true || ctx.reuseUsed.has(keyed) ||
      !canTake(ctx, keyed.owner) || !samePaint(keyed.paint, ctx))
    return undefined;
  take(ctx, keyed, parent);
  refreshKeyedPos(keyed.els[0], inner);
  ctx.reuseNext.set(inner as object, keyed);
  return keyed;
}

// The donated wrapper keeps the PREVIOUS frame's geometry — a keyed row
// that shifted position (a row inserted above it) would land at its old
// y. The keyed contract (nodes.ts) keys "the row's translate node", so
// the fresh inner carries the new coordinates: re-skin the donated
// wrapper's position from them (the subtree is untouched — identity is
// the whole point).
function refreshKeyedPos(el: ElementLike | undefined, inner: AnyDraw): void {
  if (el === undefined || inner === null || typeof inner !== "object") return;
  const pos = inner as { type?: string; x?: number; y?: number };
  // only translate's x/y are a position (scale's are factors, scissor's
  // the clip); every other wrapper stays where it was built
  if (pos.type !== "translate") return;
  el.style["left"] = `${pos.x ?? 0}px`;
  el.style["top"] = `${pos.y ?? 0}px`;
}

// Container identity (§5.1): a matching path keeps the SAME box so
// splices reorder within one parent — re-parenting the focused element
// drops focus; a fresh box (first frame, gate closed) builds everything
// fresh as before. The box is composited at the containing origin
// (atOrigin semantics of dom-painters, inlined here to keep the painter
// split acyclic).
function containerBox(ctx: ReuseCtx, record: KeyedRecord | undefined): ElementLike {
  let box = record?.box;
  if (box === undefined) {
    box = ctx.make("div");
  } else {
    tear(record!.owner);
    ctx.keptContainers.add(box);
  }
  box.style["position"] = "absolute";
  box.style["left"] = "0px";
  box.style["top"] = "0px";
  return box;
}

// The sequence/array build branch (moved from dom.ts for the keyed
// records — the file sits at the pretender file cap): the container box
// is composited at the containing origin, the keyed plan resolves
// against THIS container's previous record (index-path keyed — a key
// never matches across containers), and the path stack pops on exit.
export function buildArrayChildren(
  ctx: ReuseCtx,
  children: readonly AnyDraw[],
  parent: ElementLike,
): void {
  // a bare sequence superimposes its children at the current origin
  // (canvas semantics) — the box anchors them (tambor-0rp). The box
  // itself may be the previous frame's container (see containerBox). The
  // path is the position in the tree: every edge above pushed exactly one
  // segment, so no two containers of a frame can share it.
  const pathKey = ctx.keyedPath.join(".");
  const found = ctx.keyedPrev?.get(pathKey);
  // the box may sit inside a range already spliced elsewhere this frame
  const record = found !== undefined && canTake(ctx, found.owner) ? found : undefined;
  const box = containerBox(ctx, record);
  const prevInners = keyedPlan(record, children);
  ctx.keyedNext.set(pathKey, { children, box, owner: ctx.owner });
  placeKeyedChildren(ctx, children, box, prevInners);
  adoptOrAppend(parent, box);
  ctx.lastBox = box;
}

// The per-container placement: build/splice each child into the box,
// then drop this frame's ORPHANS (state-removed rows nobody donates —
// the persistent box would otherwise keep them visible).
function placeKeyedChildren(
  ctx: ReuseCtx,
  children: readonly AnyDraw[],
  box: ElementLike,
  prevInners: readonly (AnyDraw | undefined)[],
): void {
  const placed = new Set<ElementLike>();
  const placedOrder: ElementLike[] = [];
  for (let i = 0; i < children.length; i++)
    for (const el of withKeyedSegment(ctx, i, () =>
      buildChildWithReuse(ctx, children[i]!, box, i, prevInners[i]))) {
      placed.add(el);
      placedOrder.push(el);
    }
  // identity sweep, not a tail-count: a range names its elements even
  // when a kept nested box was already here, so placed is exact
  for (const el of [...box.children])
    if (!placed.has(el)) box.removeChild(el);
  // order pass: childList order must equal the view order (the §2 pin —
  // a keyed draw builds identically to the unkeyed shape) while moving
  // only misplaced elements (B2: a swap moves 2, insert-first inserts 1
  // and moves 0 — insertBefore shifts the tail). The box is persistent,
  // so an element already at its target index is left untouched (no
  // childList mutation).
  for (let i = 0; i < placedOrder.length; i++) {
    const el = placedOrder[i]!;
    if (box.children[i] === el) continue;
    box.insertBefore(el, box.children[i] ?? null);
  }
}

// The keyed plan for one container: the previous children's inner
// Elems per reused index (undefined elsewhere — build steps and
// null-inner keyed wrappers donate nothing).
function keyedPlan(
  record: KeyedRecord | undefined,
  children: readonly AnyDraw[],
): readonly (AnyDraw | undefined)[] {
  if (record === undefined) return children.map(() => undefined);
  return reconcile(record.children, children).map((step) => {
    if (step.op !== "reuse") return undefined;
    // a null inner (keyed(k, null)) has no range to donate — the
    // child falls through to the positional/fresh rules
    const prevInner = keyedInner(record.children[step.prevIndex]!);
    return prevInner === null ? undefined : prevInner;
  });
}
