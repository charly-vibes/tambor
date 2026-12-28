// Purpose: the SPA mount (tambor-e2y) — the testable core of the
//   browser entry: a demo app drawn through DomBackend onto the
//   real-DOM host adapter, driven by the corpus top-level wire.
// Responsibilities: mount(document, container, create, opts?) — a DomBackend
//   with the realDomFactory, and the subscription loop: every
//   forwarded event routes through the corpus event router (dispatch),
//   its intents go to app.dispatch, and the tree re-draws from
//   app.view(). The routed draw tail's paint policy is the frame
//   coalescer (add-frame-coalescing D1/D2, mountSpa boundary): state
//   applies synchronously in dispatch order, the derive+draw paints at
//   most once per animation frame by default ("coalesced"), flush()
//   drains a pending draw synchronously, "immediate" and hosts without
//   requestAnimationFrame restore the per-dispatch synchronous draw.
//   Runtime-invalidation (add-runtime-invalidation §3): the mount
//   subscribes to keep the last commit and hands every wire draw the
//   frame's render hint (ChangeSet, overlay, lane, scheme) so the
//   backend's draw() short-circuits on an identity-equal view. (The original todo wiring — createTodoApp/mountSpa —
//   moved to todo-spa.ts with add-spa-delivery: a static example
//   import here pulled apps/examples/todo into every initial chunk.)
//   Wheel input has no backend
//   listener, so the surface registers its own (tambor-gov): a raw
//   wheel becomes the corpus scroll event with the deltas on its delta
//   field, preventDefaulted so the page does not scroll. The first draw lands before any
//   event; the input surface IS the drawn root (tambor-huu): real
//   <button>/<span> children bubble their pointer events up to it, so
//   a separate canvas would only ever see synthetic hits. The mount
//   also owns the SPA focus plumbing (tambor-e5n, spa/focus.ts): the
//   corpus request-focus effect the textarea handlers emit is
//   installed into the mounted app (it sets the ::context/focus state
//   and focuses this mount's surface host), and the focus state is merged into
//   the view context (spaFocusView) so textareas see their focused
//   state. Input hardening (tambor-hyw) is surface wiring too: the
//   keydowns the app handles preventDefault (the page does not
//   scroll), pointer gestures capture the pointer and deliver a
//   synthetic mouse-up on cancel/leave/lost-capture so no down state
//   sticks, and IME composition text inserts like a paste.
//   The opt-in debug snapshot (add-spa-test-seams) is mount plumbing
//   too: when the caller asks for it, the mount publishes a read-only
//   globalThis.__tambor handle AFTER the initial draw, naming the demo
//   and returning the live app state, the raw app view and the draw
//   count; unmount clears it so it never names an unmounted demo.
//   Settings are per mount: the real font metrics it measures are bound
//   to its app's derivations and dispatches (bindApp), the drawn scheme
//   is answered by the handle, and disposing the app drops the mount's
//   scheduled draws.
//   Runtime-invalidation §4.0: the counters?: mount option opts the
//   phase-timers derive/rebuild/draw counters in for the mount's
//   lifetime (never stealing an external meter's seam); the debug
//   snapshot exposes them as counts() next to drawCount.
// Rationale: openspec/specs/example-todo/spec.md is the design authority,
//   with routeClick (backends.ts) as the host-side routing shape: the
//   host dispatches the event and hands the intent list to the app's
//   registry-aware dispatcher. Runtime.send is NOT used — its handler is
//   defaultHandler only, so registered effects like add-todo would be
//   reported unknown (found live in the bundle smoke test). makeTopApp is
//   equally out: topView wraps another event layer around todoApp's own
//   wrapOn root, and nested event layers are unroutable (bounds of a wrap
//   node is unreachable geometry). The SPA changes no app semantics; it
//   is mounting plumbing (backend_portable: the same todo definition now
//   renders as live DOM).

import { DomBackend } from "../render/dom.ts";
import { type App } from "../effects/dispatch.ts";
import { type Elem } from "../views/model.ts";
import { type TamborEvent } from "../events/event.ts";
import type { LayerRaster } from "../views/transforms.ts";
import {
  RealDomElement,
  realDomFactory,
  type HostDoc,
  type MountDoc,
  type MountElement,
} from "../interop/domhost.ts";
import { focusEffects } from "./focus.ts";
import { mountBox, wireContainerSize, type MountSize } from "./mount-size.ts";
import { wireSurfaceInput } from "./surface-input.ts";
import { wireExtentSizing } from "./extent.ts";
import { domMeasure } from "./font.ts";
import { ambientScheme } from "../render/ambient-theme.ts";
import { withLabelMeasure, type LabelMeasure } from "../label.ts";
import type { Scheme } from "../ui/theme.ts";
// The wire machinery (coalescer, view cache, lane draws, event wire,
// input surface) and the debug/counters seams live in sibling modules
// (mechanical splits); this file re-exports the public surface.
import {
  attachInputSurface,
  frameCoalescer,
  wireSurface,
  type Coalescer,
  type Wire,
} from "./mount-wire.ts";
import { wireDebugSnapshot, type DebugSnapshot } from "./mount-debug.ts";
import { mountCounters } from "./mount-counters.ts";

// The dispatch/coalescing mode (add-frame-coalescing D3): "coalesced"
// paints once per animation frame, "immediate" restores the
// per-dispatch repaint. Default "coalesced".
export type SpaMode = "coalesced" | "immediate";

export interface SpaHandle {
  readonly backend: DomBackend;
  readonly app: App;
  readonly root: RealDomElement;
  readonly surface: RealDomElement;
  /** The active coalescing mode (add-frame-coalescing D3). */
  readonly mode: SpaMode;
  /**
   * Flush any pending coalesced draw synchronously (add-frame-coalescing
   * D2) so DOM readers after a dispatch see the painted tree. In
   * "immediate" mode and the no-rAF fallback nothing is ever pending,
   * so this is a no-op there.
   */
  flush(): void;
  /** True when the last derived tree resolved with this scheme. */
  drawnSchemeIs(scheme: Scheme): boolean;
  unmount(): void;
}

// The size option's type and sources live in ./mount-size.ts (2.2);
// re-exported here because the ./spa entry answers for them.
export type { MountSize } from "./mount-size.ts";

/**
 * The mount's options: everything a consumer tunes beyond the app itself.
 * Every field is optional — `mount(document, el, app)` uses the container
 * fit and coalesced painting.
 */
export interface MountOptions {
  /**
   * The mount's box: an explicit [width, height] or "container"
   * (the default — ResizeObserver with a static-box fallback).
   */
  readonly size?: MountSize;
  /** Publish globalThis.__tambor after the initial draw. */
  readonly debug?: boolean;
  /** The demo id the snapshot names; defaults to "". */
  readonly demo?: string;
  /**
   * The dispatch/coalescing mode (add-frame-coalescing): "coalesced"
   * (default) paints once per animation frame, "immediate" restores the
   * per-dispatch repaint.
   */
  readonly mode?: SpaMode;
  /**
   * Opt in the §4.0 derive/rebuild/draw counters (the phase-timers
   * seam's enable) for the lifetime of this mount. Default off — zero
   * cost. When the seam is already enabled by an external meter, the
   * mount leaves it alone and the unmount does not disable it.
   */
  readonly counters?: boolean;
  /** Draws the view's named canvas layers (layerHost). */
  readonly layers?: LayerRaster;
}

export { type DebugSnapshot };

// The label measure/font seam lives in ./font.ts (tambor-v3s): re-exported
// from here because the browser entries and the demo backend import it
// from the mount module. `demoBackend` below uses the imported binding.
export { domMeasure, whenHostFontsReady } from "./font.ts";

// The demo backend: the real-DOM factory plus real font metrics
// (tambor-0rp) — measure with the host's computed face; jsdom falls
// back to the unit measure. The box is the mount's resolved size (2.2).
function demoBackend(
  doc: HostDoc,
  measure: LabelMeasure,
  layers: LayerRaster | undefined,
  containerSize: readonly [number, number],
): DomBackend {
  return new DomBackend({
    createElement: realDomFactory(doc),
    containerSize: [containerSize[0], containerSize[1]],
    measure,
    layers,
  });
}

// The mount's settings on its app: every derivation and dispatch a host
// runs on it — the boot-scheme redraw and the repaint included — builds
// labels with the mount's measure, and disposing the app also drops the
// mount's scheduled draws. Returns the unbind.
function bindApp(app: App, measure: LabelMeasure, drop: () => void): () => void {
  const { view, dispatch, dispose } = app;
  app.view = (context) =>
    withLabelMeasure(measure, () => view.call(app, { measure, ...context }));
  app.dispatch = (batch, ...rest: unknown[]) =>
    withLabelMeasure(measure, () => dispatch(batch, ...rest));
  if (dispose !== undefined) {
    app.dispose = () => {
      dispose.call(app);
      drop();
    };
  }
  return () => {
    drop();
    app.view = view;
    app.dispatch = dispatch;
    if (dispose !== undefined) app.dispose = dispose;
  };
}

// The mount's draw machinery (mechanical split — the demoBackend
// precedent): the coalescing mode, the sized backend and the wire —
// everything the handle answers from. The backend and wire ride the
// mount's own label measure (tambor-0rp), and the bound app's dispose,
// and unbind, kill the coalescer and the wire: no frame re-derives or
// draws into a disposed app or a detached tree.
function mountDraw(
  doc: HostDoc,
  container: MountElement,
  app: App,
  opts: MountOptions | undefined,
): {
  mode: SpaMode;
  coalescer: Coalescer | undefined;
  backend: DomBackend;
  wire: Wire;
  unbind: () => void;
} {
  const mode: SpaMode = opts?.mode ?? "coalesced";
  const coalescer = mountCoalescer(mode);
  const { backend, wire, unbind } = mountWire(
    doc,
    app,
    coalescer,
    opts?.layers,
    mountBox(container, opts),
  );
  return { mode, coalescer, backend, wire, unbind };
}

// The mount's backend and wire under its own label measure: real font
// metrics (tambor-0rp), one measure for layout and painting. The bound
// app's dispose, and unbind, kill the coalescer and the wire: no frame
// re-derives or draws into a disposed app or a detached tree.
function mountWire(
  doc: HostDoc,
  app: App,
  coalescer: Coalescer | undefined,
  layers: LayerRaster | undefined,
  containerSize: readonly [number, number],
) {
  const measure = domMeasure(doc);
  const backend = demoBackend(doc, measure, layers, containerSize);
  const wire = wireSurface(backend, app, coalescer?.paint, measure);
  const drop = (): void => {
    coalescer?.drop();
    wire.drop();
  };
  return { backend, wire, unbind: bindApp(app, measure, drop) };
}

// The coalescing mode (add-frame-coalescing D2/D3): "immediate" and
// the no-rAF fallback run today's synchronous per-dispatch draw; the
// coalesced default defers the draw tail to one paint per animation
// frame with flush() draining a pending draw. rAF is reached
// structurally and called as a METHOD of the host global (a detached
// requestAnimationFrame throws "Illegal invocation" in real browsers).
function mountCoalescer(mode: SpaMode): Coalescer | undefined {
  const frameHost = globalThis as {
    requestAnimationFrame?: (cb: () => void) => number;
  };
  const raf = frameHost.requestAnimationFrame;
  return mode === "coalesced" && typeof raf === "function"
    ? frameCoalescer((cb) => raf.call(globalThis, cb))
    : undefined;
}

// Surface wiring + the initial draw (tambor-8xm): the drawn root is
// appended, made the input surface, fed the wire route, and sized; the
// initial draw shares the wire's view cache — one derivation for mount
// + first route. The attach rides the MountElement seam (D1): the
// non-generic insertAdjacentElement, with the root beforeend of the
// container's existing children.
function mountSurface(
  backend: DomBackend,
  container: MountElement,
  route: (ev: TamborEvent) => void,
  viewFor: () => Elem,
): RealDomElement {
  const root = backend.root as RealDomElement;
  container.insertAdjacentElement("beforeend", root.host);
  const surface = attachInputSurface(backend, root);
  wireSurfaceInput(surface, route, backend);
  // Root height tracks the drawn extent per draw (tambor-8yn, extent.ts).
  wireExtentSizing(backend, root.host);
  // The initial draw shares the wire's view cache: one derivation for
  // mount + first route (tambor-8xm).
  backend.draw(viewFor());
  return surface;
}

// The mount's side-band wiring (mechanical split): request-focus is
// mount wiring — this mount's surface, this app's map (tambor-e5n) —
// plus the opt-in debug snapshot (add-spa-test-seams) and the §4.0
// counters seam (never an external meter's seam). Unmount drops all of
// them in reverse wiring order.
function mountSidebands(
  app: App,
  surface: RealDomElement,
  backend: DomBackend,
  opts: MountOptions | undefined,
): () => void {
  const removeFocus = app.install?.(focusEffects({ focus: () => surface.host.focus?.() }));
  const clearDebug = wireDebugSnapshot(app, backend, opts);
  const releaseCounters = mountCounters(opts);
  return () => {
    removeFocus?.();
    clearDebug?.();
    releaseCounters();
  };
}

// The handle assembly (mechanical split): the public answers ride the
// draw machinery; flush drains the pending coalesced draw (D2 — only
// the coalesced default ever has one pending, so this is a no-op in
// "immediate" mode and the no-rAF fallback); unmount drops the
// sidebands and the size source, unbinds the app and detaches the
// drawn root — surface == root (tambor-huu), one host element.
function mountHandle(
  draw: {
    mode: SpaMode;
    coalescer: Coalescer | undefined;
    backend: DomBackend;
    wire: Wire;
    unbind: () => void;
  },
  app: App,
  root: RealDomElement,
  drop: () => void,
): SpaHandle {
  return {
    backend: draw.backend,
    app,
    root,
    surface: root,
    mode: draw.mode,
    flush: () => draw.coalescer?.flush(),
    drawnSchemeIs: draw.wire.drawnSchemeIs,
    unmount: () => {
      drop();
      draw.unbind();
      root.host.remove?.();
    },
  };
}

/**
 * The browser mount (distribution.packaging ./spa): mount an app into a
 * page element — `mount(document, el, app, { size?, mode? })`.
 *
 * `doc` and `container` are the lib.dom `Document`/`HTMLElement` a page
 * already has (the MountDoc/MountElement member sets — no cast, jsdom
 * included); `create` builds the app (core `makeApp`); `opts.size` pins a
 * deterministic `[width, height]` box or observes `"container"` (the
 * default, ResizeObserver with a static-box fallback) and `opts.mode`
 * picks `"coalesced"` painting (default) or `"immediate"`. Returns the
 * `SpaHandle`: backend, surface, `flush()` for DOM readers after a
 * dispatch, and `unmount()` to dispose app, sidebands and size source.
 */
export function mount(
  doc: MountDoc,
  container: MountElement,
  create: () => App,
  opts?: MountOptions,
): SpaHandle {
  // D1's deliberate hole: the boundary claim is the minimal
  // MountDoc/MountElement member set; hostDoc is the widened view of
  // the SAME runtime objects (browsers and jsdom carry both surfaces).
  const hostDoc = doc as unknown as HostDoc;
  // the scheme observation precedes any derive: a mount landing after a
  // flip starts with cleared caches and derives fresh trees
  ambientScheme();
  const app = create();
  const draw = mountDraw(hostDoc, container, app, opts);
  const root = draw.backend.root as RealDomElement;
  const surface = mountSurface(draw.backend, container, draw.wire.route, draw.wire.viewFor);
  const dropSidebands = mountSidebands(app, surface, draw.backend, opts);
  const dropSize = wireContainerSize(container, draw.backend, surface, draw.wire.viewFor, opts);
  const drop = (): void => {
    dropSidebands();
    dropSize();
  };
  return mountHandle(draw, app, root, drop);
}
