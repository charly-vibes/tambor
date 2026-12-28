// Purpose: the pointer-delivery group index (tambor-54j.3 Phase 4 /
//   tambor-54j.10, event-model pointer_group_index) — the split-out
//   seam of the dispatch walk's indexed group branch.
// Responsibilities: dispatchPointerGroup — pointer delivery over one
//   group's children, served by the spatial hit index above the
//   threshold and by the reverse linear walk otherwise.
// Rationale: the child bounds snapshot is queried for the containing
//   candidates in original-position order — exactly the trial order of
//   the reverse walk — and each candidate is dispatched until one
//   responds. Children whose bounds do not contain the position are
//   skipped, which is invisible: every bounds-gated node (handler,
//   button, mismatched pointer forward) would fail its own gate
//   anyway. The carve-outs keeping the linear walk: a subtree with a
//   bubble or wrap node applies a function to the child results and may
//   synthesize intents from empty ones (on_bubble_raw,
//   wrap_on_middleware), which no bounds containment justifies; a scale
//   or rotate node moves its content outside the box its origin and
//   bounds describe; a tag outside the union is the router's to reject
//   and has no children() to inspect. The index is cached on the group's identity — the
//   route-time view cache (tambor-8xm) keeps group identity stable
//   across a no-change event stream, the same trust the cache itself
//   holds.

import { bounds, children, isElem, isGroup, origin, type Elem } from "../views/model.ts";
import { buildHitIndex, hitCandidates, type HitIndex } from "../model/spatial-index.ts";
import type { IntentList } from "../views/model.ts";
import type { TamborEvent } from "./event.ts";

type DispatchFn = (elem: Elem, event: TamborEvent) => IntentList;
// (Intent/IntentList are re-exported by bubble.ts; the local aliases
// keep the signatures readable.)

// The threshold and grid cell pointer_group_index pins.
const GROUP_INDEX_MIN = 64;
const GROUP_INDEX_CELL = 64;

interface IndexItem {
  x: number;
  y: number;
  w: number;
  h: number;
  elem: Elem;
}

interface GroupIndex {
  index: HitIndex<IndexItem> | null;
}

/** Carve-out (pure memo): the index is derived from the content of the
 * immutable group it is keyed on, so apps may share it and it dies with the
 * group. */
const GROUP_INDEXES = new WeakMap<object, GroupIndex>();

/** True when the box of origin and bounds cannot stand for the subtree. */
function subtreeUnindexable(elem: Elem): boolean {
  if (elem == null) return false;
  if (isGroup(elem)) return elem.some(subtreeUnindexable);
  if (!isElem(elem)) return true;
  const { type } = elem;
  if (type === "bubble" || type === "wrap" || type === "scale" || type === "rotate") return true;
  return children(elem).some(subtreeUnindexable);
}

// The lowest coordinates at which a pointer can still reach a handler
// below elem. bounds() measures from the origin outwards, so content moved
// to negative offsets is outside it — but the linear walk still hits it.
function reach(elem: Elem): readonly [number, number] {
  if (elem == null) return [0, 0];
  const node = elem as { type?: string; x?: number; y?: number; drawable?: Elem };
  if (node.type === "handler" || node.type === "handlers") return [0, 0]; // gated by its own bounds
  if (node.type === "translate") {
    const [x, y] = reach(node.drawable);
    return [node.x! + x, node.y! + y];
  }
  let x = 0;
  let y = 0;
  for (const child of children(elem)) {
    const [cx, cy] = reach(child);
    x = Math.min(x, cx);
    y = Math.min(y, cy);
  }
  return [x, y];
}

function groupChildIndex(elems: readonly Elem[]): GroupIndex {
  const cached = GROUP_INDEXES.get(elems);
  if (cached !== undefined) return cached;
  let linear = false;
  const items: IndexItem[] = [];
  for (let i = 0; i < elems.length; i++) {
    const elem = elems[i]!;
    if (subtreeUnindexable(elem)) {
      linear = true;
      break;
    }
    const [ox, oy] = origin(elem);
    const [w, h] = bounds(elem);
    const [rx, ry] = reach(elem);
    const x = Math.min(ox, rx);
    const y = Math.min(oy, ry);
    items.push({ x, y, w: ox + w - x, h: oy + h - y, elem });
  }
  const built: GroupIndex = { index: linear ? null : buildHitIndex(items, GROUP_INDEX_CELL) };
  GROUP_INDEXES.set(elems, built);
  return built;
}

// Pointer delivery over one group's children: the index path above
// the threshold, the reverse linear walk below it (and for the
// carve-outs) — first non-empty intent list wins.
export function dispatchPointerGroup(
  elems: readonly Elem[],
  event: TamborEvent,
  dispatch: DispatchFn,
): IntentList {
  if (elems.length >= GROUP_INDEX_MIN) {
    const { index } = groupChildIndex(elems);
    if (index !== null) {
      const pos = event.pos ?? [0, 0];
      for (const item of hitCandidates(index, pos[0], pos[1])) {
        const res = dispatch(item.elem, event);
        if (res.length > 0) return res;
      }
      return [];
    }
  }
  for (let i = elems.length - 1; i >= 0; i--) {
    const res = dispatch(elems[i], event);
    if (res.length > 0) return res;
  }
  return [];
}
