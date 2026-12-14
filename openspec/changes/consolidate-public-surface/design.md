# Design: consolidate-public-surface

## Ground truth (verified against the worktree)

- `package.json` exports: `.`, `./core`, `./spa`, `./dom`,
  `./package.json` — no components subpath; `src/core.ts` needs
  explicit named export lists for `views/model` and `effects/dispatch`
  because both export `Handler` (TS2308).
- `mountDemo(doc: HostDoc, ...)` at `src/spa/mount.ts:204-205`;
  `HostDoc` (`src/interop/domhost.ts:27`) is structural; the real
  document is cast at `src/spa/main.ts:49-52`; jsdom tests cast the
  same way (consumer probe step 5: `as unknown as HostDoc`).
- `VIEWPORT` (`src/spa/viewport.ts:9`, 300×300) is imported by the
  gallery and (before separate-library-from-apps) leaked into
  `views/fit`; the mount hard-wires it as the backend container size.
- Interop dispatch: `makeOpsApp` (`src/interop/app.ts`) +
  `interDispatch`/`makeRegistry` (`src/interop/seam.ts:27`) — a full
  second loop; `seamUpdate(opts, path, fn)` signature without ops
  materializes host persistent vectors through JS indexing (cherry
  finding, EVALUATION.md "Seam path materialization");
  `defui` (`src/interop/defui.ts:29`) derives `$k` as
  `[["keypath", k]]` ignoring the parent path.
- Docs: README Quickstart imports `./src/examples/todo/todo.ts` and
  `./src/events/dispatch.ts` (unexported); guides live in
  `src/docs/content/guides.ts` with zero code fences (Diátaxis-shaped
  but shallow); `ai/llms.txt` is generated per spec by
  `tools/gen_ai_docs.py`; `mountDemo` appears in no doc.
- Bundle reality: consumer builds measured 14.0 kB (4.9 gz) counter on
  `/core`; 44.2 kB (14.6 gz) with the mount; README quotes the 473.2 kB
  demo-PWA stamp.

## Decisions

- **D1 `mount(document, el, app, { size, mode })` over HostDoc
  widening.** `HostDoc`/`HostElement` stay structural (core stays
  DOM-free); the seam interfaces are narrowed to what the mount
  actually uses (`Pick`-style member sets with method bivariance) so
  lib.dom `Document`/`HTMLElement` satisfy them WITHOUT casts while
  jsdom and test doubles keep working. Rejected: moving the mount onto
  `lib.dom` types (would drag DOM types into the spa barrel's
  signatures and break the lib: ES2022 build); rejected: keeping the
  cast (the consumer's first-run dead end).
- **D2 Size options over auto-fit only.** `size?: [w, h] | "container"`
  (default `"container"` via ResizeObserver with a static fallback).
  Rejected: only auto-fit (gallery pixel-consistency pins rely on
  deterministic sizes in tests).
- **D3 Interop adapter = core dispatcher + ops translation at the
  boundary.** `makeOpsApp` builds a core app (per-app registry, one
  commit loop) and translates ops calls into core effects/state ops;
  `interDispatch` dies. Rejected: keeping two loops behind a unified
  facade (the loops, not the names, were the defect). `tag_namespace_kept`
  and `seam_keeps_identity` rows are unchanged — they describe the
  boundary, which stays.
- **D4 Renames over aliases.** One name per concept, no deprecated
  aliases (the repo's clean-cutover rule); the CHANGELOG carries the
  migration table. The root barrel keeps `effects`/`events`/`paths`/
  `views`/`layout` namespaces; `dispatch` names the router everywhere.
- **D5 Reference from declarations.** TypeDoc over the entry
  `.d.ts` files, linked from the docs shell; spec-derived pages stay
  for the corpus (ai/llms.txt unchanged in role). Rejected: hand-written
  reference (it is already stale — `mountDemo` is documented nowhere).

## Risks / Trade-offs

- Widen-HostDoc bivariance is a deliberate hole (structural claims are
  only as strong as the member set) — mitigated by keeping the member
  set minimal and pinned by a negative type test (an object missing a
  member must still fail).
- Docs regeneration touches the docs stamp gate; the quickstart
  compile-in-CI test is the enforcement, not a one-off.
- Interop consumers (squint/CLJS experiments) re-verified against the
  adapter — the experiments' rerun harness (`experiments/cljs-reruns`)
  is the checklist; the `DataOps` boundary contract is unchanged.

## Migration

- `mountDemo(doc, ...)` → `mount(document, el, app)` (real Document
  accepted; no cast). `makeOpsApp` callers: unchanged signature, now
  core-backed. Renamed symbols: interop `label`→ re-export of the core
  `label` (same call shape), `Handler` unified (the typed union from
  close-view-protocol), `Effect`/`Path` single home. README/docs
  updated in the same commit.
