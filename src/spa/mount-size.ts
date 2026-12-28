/**
 * The mount's size source (consolidate-public-surface 2.2) — the box the
 * mount draws at, extracted from mount.ts as a cohesive seam (the
 * demoBackend/mount-wire mechanical-split precedent): the MountSize
 * option type, the explicit-vs-container box resolution (mountBox) with
 * the static fallback (staticBox — the container's own rect, read once)
 * and the live "container" source (wireContainerSize — a ResizeObserver
 * feeds every real box back through resize_redraws and re-syncs the
 * surface box). The library injects no default viewport (VIEWPORT is a
 * gallery constant, never a library default); deterministic sizes ride
 * explicit options, and "container" is honest about its sources. The
 * observer is a host capability the corpus tree cannot express, so it is
 * reached structurally through the global (no lib.dom), the same shape
 * as the docs host seam (apps/docs/host.ts); a host without an observer
 * (jsdom) keeps the static box — the domMeasure fallback precedent
 * (tambor-0rp); every real browser ships ResizeObserver.
 */

import type { DomBackend } from "../render/dom.ts";
import type { RealDomElement, MountElement } from "../interop/domhost.ts";
import type { Elem } from "../views/model.ts";
import type { MountOptions } from "./mount.ts";

/**
 * The mount's box: an explicit [width, height] pins a deterministic
 * size (the gallery does), "container" — the default — sizes the mount
 * from the host element: live boxes through a ResizeObserver, the
 * container's static box where no observer exists. The library injects
 * no default viewport.
 */
export type MountSize = readonly [number, number] | "container";

/**
 * The structural ResizeObserver surface (no lib.dom — the docs host
 * seam precedent): one callback over entries carrying the observed
 * content box, plus the observe/disconnect controls.
 */
interface ResizeEntry {
  readonly contentRect: { readonly width: number; readonly height: number };
}

interface ResizeObserverLike {
  observe(target: MountElement): void;
  disconnect(): void;
}

// The host's ResizeObserver constructor, reached structurally; jsdom
// ships none and the caller degrades to the static box.
function resizeObserverCtor():
  | (new (callback: (entries: readonly ResizeEntry[]) => void) => ResizeObserverLike)
  | undefined {
  return (
    globalThis as {
      ResizeObserver?:
        | (new (callback: (entries: readonly ResizeEntry[]) => void) => ResizeObserverLike)
        | undefined;
    }
  ).ResizeObserver;
}

/**
 * The static fallback box: the container's own rect, read once. jsdom
 * reports 0x0 — the mount draws anyway and never substitutes a library
 * default; a host with a ResizeObserver corrects it live.
 */
function staticBox(container: MountElement): readonly [number, number] {
  const rect = container.getBoundingClientRect();
  return [rect.width, rect.height];
}

// The mount's box: the explicit size, else the container's static box
// (a "container" mount with a ResizeObserver corrects and updates it
// live).
export function mountBox(
  container: MountElement,
  opts: MountOptions | undefined,
): readonly [number, number] {
  const size: MountSize = opts?.size ?? "container";
  return size === "container" ? staticBox(container) : size;
}

// The live "container" source: every real box re-sizes the backend
// (resize_redraws), re-syncs the surface box and redraws at the live
// size; degenerate 0x0 boxes (a hidden container) are skipped until a
// real box arrives. An explicit size wires nothing (the box is pinned)
// and the disposer is a no-op.
export function wireContainerSize(
  container: MountElement,
  backend: DomBackend,
  surface: RealDomElement,
  viewFor: () => Elem,
  opts: MountOptions | undefined,
): () => void {
  const size: MountSize = opts?.size ?? "container";
  const Observer = size === "container" ? resizeObserverCtor() : undefined;
  if (Observer === undefined) return () => {};
  // every real box: resize_redraws, surface box sync, redraw at live size
  const sync = (box: readonly [number, number]): void => {
    backend.resize([box[0], box[1]]);
    surface.host.style.setProperty("width", `${box[0]}px`);
    surface.host.style.setProperty("height", `${box[1]}px`);
    backend.draw(viewFor());
  };
  const observer = new Observer((entries) => {
    // the last entry is the most recent box observation
    const box = entries[entries.length - 1]?.contentRect;
    if (box === undefined || !(box.width > 0) || !(box.height > 0)) return;
    sync([box.width, box.height]);
  });
  observer.observe(container);
  return () => observer.disconnect();
}
