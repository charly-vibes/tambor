# Consolidate the public surface

## Why

The package ships two parallel APIs with clashing names, and the
browser mount is unusable from a real page without casts:

- **Unreachable code.** 108 of 174 emitted modules are unreachable from
  any `exports` entry (`package.json`): the component set (textarea,
  select, scrollview, virtual_list, numeric, hover), `defineComponent`,
  the event router `dispatch`, and `mountDemo`'s own module are not
  exported, while the docs guides teach them
  (`src/docs/content/guides.ts`).
- **Name collisions.** Three different `label`s (interop
  `src/interop/views.ts:24`, views `label`, `dist/label.js` from an
  earlier layout); two `Handler` types (views vs effects — the explicit
  export lists in `src/core.ts:10-12` exist only to dodge TS2308); two
  `Effect` types; two `Path` types; `dispatch` is the effects namespace
  at the root barrel (`src/index.ts:13-19`) and the event router in the
  README Quickstart.
- **Two dispatchers.** `makeOpsApp`/`interDispatch`/`makeRegistry`
  (`src/interop/app.ts`, `src/interop/seam.ts`) duplicate
  `makeApp`/`defeffect`-replacement semantics — about five app loops
  exist across `app/`, `spa/`, `interop/`.
- **The mount rejects a real document.** `mountDemo(doc: HostDoc, ...)`
  (`src/spa/mount.ts:204-205`) with the structural `HostDoc`
  (`src/interop/domhost.ts:27`) fails `tsc` against lib.dom `Document`
  (TS2345, 40+ member mismatches ending "…and 38 more"); the repo's own
  entry casts (`src/spa/main.ts:49-52` `globalThis.document as HostDoc`).
  The mount size is the fixed gallery constant `VIEWPORT = [300, 300]`
  (`src/spa/viewport.ts:9`).
- **Docs teach unreachable imports.** The README Quickstart imports
  `./src/...` paths (an example module and the unexported router) and
  casts `state as typeof todoState` — the factory's function type
  (TS2345 in-repo). The consumer probe needed 7 steps and 2 dead ends
  to first render.
- **README claims ahead of the code**: "invalid combinations fail at
  compile time" (the public surface is `unknown`-typed), "model-checked"
  (24/32 specs, all `exploration_only`, 0 invariants), "real
  `<button>`s ... natively accessible" (no `click` listener — keyboard
  activation never reaches the app; a11y model is tambor-2ep, 0/8).

## What Changes

- **Export map**: `/core` (views, layout, typed makeApp/dispatch, paths,
  events, model — the DOM-free core), `/components` (the component set
  + `defineComponent`/`call`/`render` + component effect maps),
  `/dom` (DomBackend, domsim, host adapter), `/spa` (mount),
  root barrel (everything, unchanged contract). Everything exported is
  reachable; nothing is exported that is not tested.
- **`mount(document, el, app, options)`** replaces `mountDemo`: accepts
  lib.dom `Document`/`HTMLElement` (the `HostDoc`/`HostElement`
  structural seams widened to be satisfied by the DOM types — method
  bivariance or `Pick`-based structural typing per design D3), takes
  `size` / container-fit instead of the fixed 300×300 constant, and is
  documented in the reference. `mountDemo` is deleted (clean cutover);
  the gallery and docs shell call `mount`.
- **Interop becomes an adapter over the core**: `makeOpsApp` rides the
  core `makeApp` dispatcher (per-app registry from
  move-app-state-into-app, data-out effects from
  make-effects-transactional) with the `DataOps` seam as its only
  difference; the second dispatch loop is deleted. `seamUpdate` takes
  the ops argument (`src/interop/seam.ts:61-67` today converts host
  Maps through JS-object paths silently); `defui` derives `$k` from the
  parent path (`src/interop/defui.ts:29` today roots at
  `[["keypath", k]]`).
- **One name per concept**: `label` (the view node constructor),
  `Handler` (the typed handler union), `Effect`, `Path`, `dispatch`
  (the router; the effects namespace stays `effects` on the root
  barrel). Renames are compile-time breaks recorded in the migration
  table.
- **Docs match the surface**: README Quickstart rewritten against the
  package name (compilable), the todo tutorial becomes a from-scratch
  counter, guides import only public entries, and the API reference is
  generated from the emitted declarations (TypeDoc) instead of per-spec
  pages. The three claims above are corrected to describe strict
  -profile behavior, the exploration-only status of model checking,
  and the cosmetic-until-wired state of native buttons (with the
  tambor-2ep pointer).

## Non-goals

- No accessibility or soft-keyboard implementation (tambor-2ep,
  tambor-rtt) — only honest claims plus the `click`-routing pointer to
  that work.
- No bundle-size work; the README reports per-entry consumer sizes
  (measured: counter via `/core` 14.0 kB / 4.9 kB gz; `/core` + mount
  44.2 kB / 14.6 kB gz) instead of the demo-PWA 473 kB figure.
- No new capabilities (islands, inspector) — add-host-interoperability
  and add-runtime-inspector target this change's `mount` and export map.
- No export deprecation shims: breaking renames land once, recorded in
  CHANGELOG (0.x semantics).

## Impact

- Affected specs: `distribution-packaging` (MODIFIED: `core_subpath_split`
  gains the components subpath and the reachable-surface rule),
  `interop-model` (ADDED: single dispatcher — interop apps ride the
  core dispatcher; MODIFIED prose for `ops_bound_to_app` naming the
  core App), `app-toplevel`/`interaction-lane` unaffected.
- Affected code: `src/index.ts`, `src/core.ts`, `src/dom.ts` (new
  components barrel + entry), `src/spa/mount.ts` (`mount` + options),
  `src/spa/main.ts`, `src/docs/main.ts`, `src/interop/{app,seam,defui,views}.ts`,
  README.md, `src/docs/content/**`, `ai/llms.txt` regeneration,
  `tools/gen_ai_docs.py` if it reads the surface.
- Affected tests: `tests/distribution-packaging.test.ts` (subpath
  map), `tests/spa-mount*.test.ts` (`mount`), consumer-shaped compile
  test (a fresh-project compile of README quickstart + tutorial in CI —
  the docs gate).
- Dependencies: all five prior changes (surface snapshot from
  add-architecture-guards pins the new map; typed core from
  close-view-protocol is what the docs teach).
- Risk: rename churn for early consumers — 0.x, one CHANGELOG table;
  docs regen drift — covered by the docs stamp gate and
  `tools/check_docs_content.mjs`.
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
