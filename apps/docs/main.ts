// Purpose: the docs SPA entry (add-docs-site task 2.2) — mounts the
//   docs shell through the shared spa host: journey-grouped nav
//   (getting started / guides / reference / examples, D7 reader
//   order) plus a content pane rendering the selected page module.
// Responsibilities: mountDocs(doc, container) — docs app state is the
//   current page name plus its async-loaded verbatim body plus the page
//   whose heading holds DOM focus; the nav renders every registry page
//   under its journey group as a real DOM control (the corpus button
//   node paints a native <button>, focusable and keyboard reachable —
//   task 3.1) with the current entry marked (▸ prefix; task 5 layers
//   the theme highlight on top, the glyph keeps "current" legible
//   headless), a select-page effect swaps the page and kicks the D6
//   dynamic import for the body (the wire's async-dispatch path
//   re-draws on arrival), and the pane draws title, statement,
//   description and body lines as tambor elems. The focus move runs
//   after the arrival draw (tambor-3tq: the arrival batch is builtin
//   path sets — one dispatch = one draw — and dom.ts's focus hook
//   fires on it directly). checkGroups runs at mount so an ungrouped page
//   fails loud before any nav render.
// Rationale: openspec/changes/add-docs-site/specs/docs-site/spec.md
//   "Site shell and navigation" is the design authority; the shell is
//   mounting plumbing over makeApp/dispatch with no semantics of its
//   own (tambor-cie gallery precedent), and the host is the spa mount
//   reused wholesale — imported, not moved (task 2.2 helper clause);
//   its default "container" size observes the shell container live.

import { mount, whenHostFontsReady, type SpaHandle } from "../../src/spa/mount.ts";
import {
  makeApp,
  defaultHandler,
  CONTAINER_SIZE_KEY,
  type App,
  type Backend,
  type Effect,
  type ViewContext,
} from "../../src/effects/dispatch.ts";
import type { Path } from "../../src/effects/paths.ts";
import { call, render } from "../../src/model/component.ts";
import { dropdown, selectEffects, selectRefs } from "../../src/components/select/dropdown.ts";
import { selectListRefs } from "../../src/components/select/list.ts";
import type { Options } from "../../src/components/select/types.ts";
import type { HostDoc, HostElement } from "../../src/interop/domhost.ts";
import { button, label, withColor } from "../../src/views/nodes.ts";
import type { Elem, Vec2 } from "../../src/views/model.ts";
import type { DomBackend } from "../../src/render/dom.ts";
import { VIEWPORT } from "../gallery/viewport.ts";
import { wireDocsHost } from "./host.ts";
import { checkGroups } from "./content/check.ts";
import { wireDocsDom } from "./dom.ts";
import { ambientColor, resolveAmbient } from "./theme.ts";
import { CURRENT, NAV, type NavGroup } from "./nav.ts";
import { collapsedNav } from "./breakpoint.ts";
import { pageView } from "./page.ts";
import {
  generatedPages,
  pageLoaders,
  type GeneratedPage,
} from "./content/generated/registry.ts";
import { PAGE_DEMOS } from "./content/demos.ts";
import { wireDocsEmbed } from "./embeds.ts";
import { scrollbarRefs } from "../../src/components/scrollview/scrollbar.ts";
import { showcaseShell, stackedShell } from "./layout.ts";

export type DocsHandle = SpaHandle;

// The current-entry marker drawn on the nav label.
// (CURRENT lives in nav.ts — one home for the marker spelling.)

interface DocsState {
  readonly page: string;
  readonly body: string | null;
  // The page whose pane heading holds DOM focus (null when none) —
  // the arrival batch writes it (tambor-3tq).
  readonly focus: string | null;
  // The collapsed-nav dropdown (task 6): the select component writes
  // these through the dispatcher builtins — the open flag and the
  // ::extra scratch tree (component.model top-level-ui semantics, the
  // gallery's createSelectDemo shape).
  readonly "open?": boolean;
  readonly "::extra": Record<string, unknown>;
  // The showcase scroll (task 8): the docs pane's own scroll offset —
  // the wheel intents of the showcase scrollview update this path, and
  // the view rederives with it (context.scroll for the pin).
  readonly offset: Vec2;
}

// The window media-query seam: real browsers expose matchMedia on the
// window (globalThis), NOT on the document, so the HostDoc seam only
// covers shims (jsdom/test doubles). mountDocs tries the doc seam first
// and falls through to the host, then to null (light scheme).
const mmHost = globalThis as {
  matchMedia?: (query: string) => { matches: boolean } | undefined | null;
};

// The paths the dropdown component speaks (gallery idiom).
const PAGE_PATH: Path = [["keypath", "page"]];
// The arrival writes (tambor-3tq): builtin path sets keep the arrival
// commit's ChangeSet KNOWN, so the routed request frame's pending draw
// tail skips on the identity-equal view.
const BODY_PATH: Path = [["keypath", "body"]];
const FOCUS_PATH: Path = [["keypath", "focus"]];
const OPEN_PATH: Path = [["keypath", "open?"]];
const EXTRA_ROOT: Path = [["keypath", "::extra"]];

// The state step one effect makes, carrying every untouched field —
// the dropdown's open flag and scratch tree survive navigation.
function withFields(state: DocsState, patch: Partial<DocsState>): DocsState {
  return { ...state, ...patch };
}

// The docs dispatch, assigned once createDocsApp builds the app — the
// handler kicks the body import through it (async applies re-draw via
// the wire's rerender path, tambor-a45).
let dispatchDocs: App["dispatch"] | null = null;

// The live backend cell: the mount builds the app before the demo
// backend exists, so the app's backend record reads the container size
// through this cell and mountDocs fills it right after mount — every
// derivation path (wire cache, host resize) then derives against the
// live size instead of the mount-time VIEWPORT constant (task 4.2).
const liveBackend: { backend: DomBackend | null } = { backend: null };

// The navigation sequence: one up-counter per requested navigation, so
// a load that lost the race to a later navigation lands nothing (the
// token replaces the old body-loaded page guard — the arrival no
// longer re-checks the page, tambor-3tq).
let navSeq = 0;

// The focus hook one mount installs (wireDocsDom): the arrival fires it
// directly — a docs-focus dispatch here would mark the arrival commit's
// ChangeSet unknown, and the pending routed draw tail would then be
// forced to rebuild the identical tree (tambor-3tq's second draw).
let fireFocusHook: ((page: string) => void) | null = null;

// Body loaders resolve outside the pure handler: the import result
// comes back as the page-arrival batch — body and focus target as
// builtin path sets, so the arrival commit's ChangeSet stays KNOWN and
// the routed request frame's pending draw tail skips on the
// identity-equal view (one dispatch = one draw, tambor-3tq).
async function loadBody(name: string): Promise<void> {
  const token = ++navSeq;
  const load = pageLoaders[name];
  if (load === undefined) {
    throw new Error(`docs: no loader for page ${name}`);
  }
  const mod = await load();
  if (token !== navSeq) return;
  dispatchDocs?.([
    ["set", BODY_PATH, mod.content],
    ["set", FOCUS_PATH, name],
  ]);
  fireFocusHook?.(name);
}

// select-page swaps the page and drops the stale body, then schedules
// the D6 dynamic import; body-loaded stores the fetched content.
function docsHandler(state: unknown, effects: readonly Effect[]): DocsState {
  let next = state as DocsState;
  for (const effect of effects) {
    next = applyEffect(next, effect);
  }
  return next;
}

// The dispatcher builtins (set/update — the dropdown's selection and
// open toggle): the default handler applies the path write; a set that
// lands on the page path is page NAVIGATION, so it drops the stale body
// and kicks the import exactly like select-page.
function builtinEffect(state: DocsState, effect: Effect): DocsState {
  const next = defaultHandler(state, [effect], {}) as DocsState;
  const arg = effect[1];
  const value = effect[2];
  // Structural page-path check (A-CLAR-002): the dropdown's derived set
  // spells the same one-keypath path as PAGE_PATH; a runtime path step
  // is the ["keypath", name] navigator array (an object spelling is
  // accepted for lens-composed paths).
  const navigates =
    effect[0] === "set" &&
    isPagePath(arg) &&
    typeof value === "string" &&
    value !== state.page;
  return navigates ? selectPage(next, value as string) : next;
}

// The state step one effect makes — each effect kind is its own named
// step, so the handler keeps its complexity under the gate.
function applyEffect(state: DocsState, effect: Effect): DocsState {
  const kind = effect[0];
  const arg = effect[1];
  if (kind === "set" || kind === "update") {
    return builtinEffect(state, effect);
  }
  if (kind === "select-page" && typeof arg === "string") {
    return selectPage(state, arg);
  }
  return state;
}

// The page swaps, the stale body drops, and the body load starts —
// carrying the dropdown's open flag and scratch tree (withFields).
function selectPage(state: DocsState, page: string): DocsState {
  void Promise.resolve().then(() => loadBody(page));
  return withFields(state, { page, body: null, focus: null });
}

// The structural page-path check builtinEffect navigates on: a
// runtime path step is the ["keypath", name] navigator array; an
// object spelling ({ keypath }) is accepted for lens-composed paths.
function isPagePath(arg: unknown): boolean {
  if (!Array.isArray(arg) || arg.length !== 1) return false;
  const step: unknown = arg[0];
  if (Array.isArray(step)) return step[0] === "keypath" && step[1] === "page";
  if (step !== null && typeof step === "object") {
    return (step as { keypath?: unknown }).keypath === "page";
  }
  return false;
}

// A nav entry: a real DOM control (the corpus button node paints a
// native <button>, focusable and keyboard reachable — task 3.1)
// carrying the select-page intent.
function navEntry(page: GeneratedPage, current: string): Elem {
  const text = page.name === current ? CURRENT + page.title : page.title;
  // the nav role ink paints the button text (tambor-xtc)
  return withColor(ambientColor("nav"), button(text, () => [["select-page", page.name]]));
}

function navGroup(group: NavGroup, current: string): Elem[] {
  const pages = generatedPages.filter((p) => p.group === group.id);
  // The group header speaks the heading role (task 5: views consume
  // mapped roles from ./theme.ts, never tokens or literals). Inside the
  // layout's translate wrapper the with-color wrapper paints ink only —
  // the auto-extent background paints nothing (tambor-2jz).
  return [
    withColor(ambientColor("heading"), label(group.header)),
    ...pages.map((p) => navEntry(p, current)),
  ];
}

// The collapsed-nav dropdown (task 6.2): every registry page as a
// [name, title] option; selection writes the page path through the
// dispatcher builtins and the dropdown closes itself (select_closes).
// The gallery's createSelectDemo is the integration idiom.
function navDropdown(s: DocsState): Elem {
  const options: Options = generatedPages.map((p) => [p.name, p.title]);
  return render(
    call(
      dropdown,
      {
        selected: s.page,
        options,
        $selected: PAGE_PATH,
        "open?": s["open?"],
        "$open?": OPEN_PATH,
      },
      { extra: s["::extra"], $extra: EXTRA_ROOT },
    ),
  ) as Elem;
}

export function docsView(state: unknown, context: ViewContext): Elem {
  const s = state as DocsState;
  const page =
    generatedPages.find((p) => p.name === s.page) ?? generatedPages[0]!;
  const size = contextSize(context);
  const demo = PAGE_DEMOS[page.name];
  const wide = !collapsedNav(size[0]);
  const scroll: Vec2 = s.offset;
  // The breakpoint branch (task 6.2, design D3): below 600 px the nav
  // collapses to a top-bar dropdown; at or above it the journey-grouped
  // chrome renders. A demo page at or above the breakpoint composes the
  // showcase (task 8.2, design D5 — scrollview + scrollytelling pin);
  // everything else stacks the demo band above the prose — the pin's
  // inactive flow.
  const chrome = wide
    ? NAV.flatMap((group) => navGroup(group, s.page))
    : [navDropdown(s)];
  const prose = pageView(page, s.body, size[0]);
  return demo !== undefined && wide
    ? showcaseShell(chrome, prose, demo, scroll, size)
    : stackedShell(chrome, prose, demo, size);
}

// The container size a derivation is against: the render context carries
// it under the stretch key (make-app injects the backend's size; the
// docs host derives with the live box). A bare call without a context
// falls back to the mount viewport.
function contextSize(context: ViewContext): Vec2 {
  const size = context[CONTAINER_SIZE_KEY];
  if (
    Array.isArray(size) &&
    typeof size[0] === "number" &&
    typeof size[1] === "number"
  ) {
    return [size[0], size[1]];
  }
  return [VIEWPORT[0], VIEWPORT[1]];
}

function createDocsApp(): App {
  checkGroups(generatedPages);
  const app = makeApp({
    view: docsView,
    state: {
      page: generatedPages[0]!.name,
      body: null,
      focus: null,
      "open?": false,
      "::extra": {},
      offset: [0, 0],
    } satisfies DocsState,
    backend: appBackend(),
    handler: docsHandler,
    effects: selectEffects,
    refs: [selectRefs, selectListRefs, scrollbarRefs],
  });
  // Read the dispatch at call time: the mount wraps app.dispatch with
  // the async re-draw path (tambor-a45) only after this app is built,
  // and the body load must go through that wrapper or the pane never
  // shows the loaded body.
  dispatchDocs = (batch, ...rest) => app.dispatch(batch, ...rest);
  return app;
}

// The app's backend record: the container size reads through the live
// cell, so derivations see the mounted backend's size once mountDocs
// fills it (and the mount viewport before that).
function appBackend(): Backend {
  return {
    get containerSize(): readonly [number, number] | null | undefined {
      const backend = liveBackend.backend;
      return backend === null ? VIEWPORT : backend.containerSize;
    },
  };
}

export function mountDocs(doc: HostDoc, container: HostElement): DocsHandle {
  // The theme ambient resolves once per mount through the host's
  // media-query seam (task 5.2): every view derivation then reads the
  // matched scheme's token colors without touching ui/theme. Real
  // browsers hang matchMedia on the window, so the doc seam covers
  // shims and the host matcher is the live-browser path.
  resolveAmbient(
    (query) => doc.matchMedia?.(query) ?? mmHost.matchMedia?.(query) ?? null,
  );
  const handle = mount(doc, container, createDocsApp);
  liveBackend.backend = handle.backend;
  // The host seams: the keyboard activation of a nav control and the
  // focus effect (task 3.2), and the live size source
  // (task 4.2) — observed container boxes re-derive the shell.
  const dom = wireDocsDom(handle.surface.host, container, handle.app, (batch) => {
    handle.app.dispatch(batch);
  });
  fireFocusHook = dom.focusHook;
  // the app's backend reads the live container size, and its bound view
  // carries the mount's label measure
  const dropHost = wireDocsHost(container, handle.backend, () => handle.app.view());
  // The demo embed seam (task 7.2): one demo mounted over the drawn
  // slot, kept in sync by the wrapped backend.draw.
  const dropEmbed = wireDocsEmbed(doc, container, handle);
  const unmount = handle.unmount;
  return {
    ...handle,
    unmount: () => {
      dropEmbed();
      dropHost();
      unmount();
      fireFocusHook = null;
      dom.drop();
    },
  };
}

// The self-boot (live Pages incident 2026-11-10): docs/main.js loads as
// <script type="module"> and the entry mounts itself — the host page
// never calls mountDocs (gallery spa/main.ts precedent). Guarded on a
// document so non-browser consumers (vitest imports, the type-stripping
// build tool) stay side-effect-free.
const bootDoc = (globalThis as { document?: unknown }).document as
  | HostDoc
  | undefined;
if (bootDoc !== undefined) {
  const d: HostDoc = bootDoc;
  // The shell's font face must be ready before any view is built
  // (tambor-v3s) — see spa/main.ts.
  await whenHostFontsReady(d);
  mountDocs(d, d.getElementById("app") ?? d.body);
}
