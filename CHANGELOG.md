# Changelog

All notable changes to `@charly-vibes/tambor` are documented here.
The package is 0.x: minor bumps may ship features and adjustments;
breaking renames would call a minor bump too (0.x semver convention).

## [0.3.0] — 2026-12-28

### Surface consolidation — migration table (consolidate-public-surface)

One name per concept on the public surface. Breaking renames, 0.x rules —
no aliases; update import sites once.

| Old | New |
| --- | --- |
| root barrel `dispatch` (the effects namespace, `effects/dispatch`) | `effects` — the effects machinery namespace; `dispatch` on the root barrel is now the event router (`events/dispatch`: `dispatch(view, event, profile?, refs?)`) |
| interop `label` wrapper (`src/interop/views.ts`) | removed — `label` is the core view constructor (`views/model`), re-exported from the interop barrel and the root entry with the same call shape (`label(text)`) |
| `label(num)` in `src/label.ts` (the decimal string of a number) | `decimalString(num)` — module-level rename; was never on the package surface |
| `Handler<S>` from `effects/dispatch` (the state handler) | `StateHandler<S>` — `Handler` is now only the view handler union (a function, a constant intent list or a ref, `views/nodes`) |
| `mountDemo(doc, …)` | `mount(document, el, app, { size?, mode? })` |
| `interDispatch` | removed — `makeOpsApp` apps ride the core `makeApp` dispatcher; the second dispatch loop is gone. The ops registry entries are core effect functions (data in, data out: `(ctx, ...args) => readonly Effect[] | void`), the ops app publishes one commit per dispatch (`app.subscribe`), and its quirks ride the `membrane` profile. Builtin effect paths normalize once at the dispatch boundary through the caller's ops, so host path forms (a cherry persistent vector) are first-class end to end |
| `seamUpdate(state, path, fn, ...args)` | `seamUpdate(state, path, fn, args?, options?)` — the ops argument routes the update through the caller's `DataOps`; the update function's extra arguments travel as one array. `seamSelect`/`seamSet`/`seamDelete` accept any iterable of steps and materialize host paths once at the boundary (a persistent-vector keyword path needs no `to-array`) |
| `defui` `$k` = `[["keypath", k]]` (parent path ignored) | `defui` derives `$k` from the parent path: the props map's path passed as the `$` prop (`$k = concat($, [["keypath", k]])`); a call without `$` derives from the root, as before, and an explicit pass always wins |

`Effect` and `Path` needed no rename: each has a single home
(`effects/dispatch`, `effects/paths-core` via `effects/paths`); an app's
closed effect union is `AppEffect<S, E>`.

- Added: `textareaEffects(options)` — `src/components/textarea/effects.ts`, the installable effect map for the textarea's editing intents (insert-text, insert-newline, delete-backward, delete-forward, the char/line/word and boundary moves, select-all, undo, redo). Each applier expands its intent into the builtin update that re-applies `applyTextareaIntents`, so the map composes beside an app's own maps with `makeApp({ effects: [todoEffects, textareaEffects()] })`, one map serves every textarea of an app (the intent arguments carry the paths), and the declared profile picks the interpreter branch. The gallery todo demo, the todo SPA mount, the todomvc bench demo and the file-selector runner install it and run the default strict profile — membrane dropped those edits before.
- Added: the DOM backend anchors every keyed wrapper's built element with its declared key as `data-id` (written only on change, moved by keyed splices), and the todo app keys its rows by id and its new-todo textarea as `"new-todo"` — the drawn tree carries identity anchors for focus restoration, with no drawn-geometry change.
- Fixed: the gallery todo demo's view merges the focus context (`spaFocusView`), so the corpus request-focus effect reaches the new-todo textarea — clicking it now focuses and typing edits, on the SPA wire, under the strict profile.
- Fixed: the textarea's fallback `indexAt` passes the click's y to the shared `indexForPosition`, so membrane-profile textareas place clicks on the clicked line when the prop route is absent.
- Fixed: the shared `indexForPosition` places multi-line text on the clicked line — the line from y over the measure's line box, the column from x — so the canvas, DOM and text backends put the cursor where a click landed (past a line's end at its content end, an empty line at its start); without y the walk stays single-line. The shipped examples' textareas dropped their `indexForPosition: () => 0` stubs and the editor demo passes its line pitch as `metrics: { lineHeight }` data, so the editor, logo, notebook and form-200 views hold no closures of their own and pass `toJson`/`assertPortable` for the textarea's sake.
- Fixed: `["lane", key, ref]` and, in ops apps (which now take `refs`), `["update", path, ref]` apply the ref; calling an effect uninstall twice no longer removes a later install; an effect that keeps deferring itself fails with `deferred dispatch cap (1024) exceeded` instead of overflowing the stack; registering a builtin effect name throws.
- Fixed: the canvas backend's `requestDraw` repaints the hosted runtime's current render in both its flushes (headless immediate and raf-scheduled), so an input event's state change reaches the screen without waiting for a resize or an explicit draw; raf coalescing keeps one draw per event.

### Breaking

- `defeffect` and `lookupEffect` are gone: effects belong to an app. Pass
  them as `makeApp({ effects })` (a map, or a list of maps; a type shared
  by two maps throws). Components export their maps: `hoverEffects`,
  `selectEffects`, `numericEffects`, `workerEffectEffects(client)`.
- `request-focus` is installed by the SPA mount into the mounted app, so
  two mounts on one page each focus their own surface.
- `drawnSchemeIs` is gone from `./spa`: ask the mount handle,
  `handle.drawnSchemeIs(scheme)`.
- Registered effects are data in, data out:
  `(ctx, ...args) => readonly Effect[] | void`. They no longer receive
  `dispatch`: return the follow-up effects instead, and apply effects
  later (a reply, a timer) with `ctx.later(effects)`.
- A dispatch is a transaction. If any effect throws, state and lane stay
  as they were, no commit is published, no repaint is scheduled and the
  error is re-thrown. A dispatch made while one is running is applied
  after it commits.
- `makeApp` is strict by default: an unknown effect type, a path that
  addresses nothing (deleting an absent key, writing past the end of a
  sequence) and a dispatch after `dispose()` throw. Pass
  `profile: "membrane"` to report and skip them as before.
  `defaultHandler` is strict too unless its context says
  `profile: "membrane"`.
- Custom state handlers are typed with `HandlerContext`; `EffectContext`
  is what registered effects receive.
- `Handler` is a union (function, list or ref): code that calls
  `node.handler(...)` or `node.onClick(...)` itself goes through
  `fnOf(value, app.refs)`.
- A scrollbar drag is a ref: an app that routes drags through
  `makeTopApp` passes `refs: scrollbarRefs`. `topEventHandler` takes the
  app (`{ profile, refs }`) instead of a profile.
- A batch with a `by-key` step that matches no row no longer throws from
  `app.dispatch`: it changes nothing and is given to
  `makeApp({ onMissingRow })`, or logged.

### Added

- A `@charly-vibes/tambor/components` subpath exports the component set
  with `defineComponent`/`call`/`render` and the component effect and
  ref maps; `…/core` stays DOM-free. `npm run api-docs` emits the TypeDoc
  API reference from the packed declarations.
- Builtin effect names are reserved: an effect map that registers `set`,
  `update`, `lane` or another builtin type is refused at install
  (`builtin effect type cannot be registered`).
- Portable handlers: a ref (`{ ref, with }`, built with `defref`) is
  accepted wherever a handler, button, wrap, bubble or intercept function
  is, by the `update` effect, the `filter` navigator and `start-scroll`;
  a list of intents is a constant handler. Names belong to the app:
  `makeApp({ refs })`. Closures keep working.
- Named canvas layers: `canvasLayer({ name, width, height, draw })`
  builds a `canvas-layer` node from a data id, so the view is plain data.
  `layerHost(layers, find)` redraws it by name; pass the result as
  `layers` to `mount`, a backend or `rasterize`.
- Every node is one `Elem` union: the backend primitives (`arc`, `rotate`,
  `scale`, `scissor`, text selection and cursor, image) and the `onBubble`
  and `wrapOn` nodes have bounds, children and `makeNode`. The `EventElem`,
  `LabelNode` and `VStackNode` types are gone; use `Elem`, `Label` and
  `TranslateNode`. `vstack` now stacks, measures and draws its children.
- The DOM backend draws box corner radius and stroke width, `rotate`,
  `scale`, `scissor`, image pixels and the checkbox, as the canvas
  backend does.
- Both backends deliver `mouse-move-global`, and pointer events carry
  `pointerType`.
- `app.dispose()` closes an app's dispatch loop: later dispatches throw
  (reported and ignored under the membrane profile), and scheduled
  repaints and draws are dropped.
- The label measure is per mount: `mount` measures the host font for
  its own app and views read it as `context.measure`; `app.view(context)`
  accepts extra context entries.

### Changed

- DOM reuse keys on element identity plus the inherited paint context:
  a `withColor`, `with-style` or `with-stroke-width` change repaints
  stable children instead of leaving stale pixels, while an unchanged
  context still splices.
- A hovered select row uses the new `hover` and `on-accent` theme
  tokens. The hover button's fill follows the `hover` token in dark.
- A `button` node paints its text with the threaded with-color ink like
  a label does (the docs nav buttons consume the `nav` role).
- A docs navigation costs one full doc-tree draw: the arrival batch
  carries the body and focus writes as builtin path sets (the commit's
  ChangeSet stays known, so the routed request frame's pending tail
  skips on the identical tree), and the page-path navigation check
  recognizes the `["keypath", ...]` step spelling, so a dropdown
  selection kicks the body import again.

### Fixed

- Keydown normalisation refuses every named control key without an editor
  intent (Tab, Escape, PageUp/Down, Insert, F-keys, ...): none of them
  composes its name into text any more; Delete forwards as `delete`,
  Home/End as `home`/`end`.
- `fromJson` refuses a node whose type is not a string, which could slip a
  ref's data past its check.
- `fromJson` holds the effect list of a `start-scroll` to the allow list.
- The top handler no longer emits a plain list found in `scroll-state`, so
  a `set` cannot plant effects there; a list-form `start-scroll` is stored
  as a function.
- Stale textarea intents that write only a removed todo row's editing
  scratch are refused like any stale keyed-row intent: the row's scratch
  is addressed through the row's by-key path (its reserved `::extra`),
  so the batch changes nothing and is reported via `onMissingRow`
  instead of applying to the dead scratch (tambor-53gx).
- A shared (`handlers`) node naming no event forwards to its drawables
  instead of throwing.
- A node type such as `constructor` is unknown like any other foreign type.
- `fromJson` refuses `image` and `canvas-layer` sizes that are negative, not
  finite or above the new `maxPixels` host option.
- A canvas pointer move is one redraw, not two, and neither backend derives the
  view again for the global-move check when the move changed nothing.
- Deferred dispatches that queue in turn stop at a cap of 1024 with a
  named error instead of overflowing the stack.
- `overflowNodes` reports the wide node, no longer also the event wrappers
  around it.
- A DOM redraw now matches a fresh draw: hovering a select row no longer
  removes the other rows, later content is layered on top, and a new
  first keyed row no longer empties the one below.
- Component props that differ only as `NaN`/`null`, `-0`/`0`, or by the
  content of a `Map` or `Set` no longer share a cached render. A
  `BigInt` prop no longer throws.
- Clicks reach content at negative offsets in groups of 64 or more.
- Routing no longer throws on `image` and `scissor` nodes.
- Slider dragging works, and releasing off the track ends it.
- `on-hover` and the hover button respond to real pointer events.
- Paste and cut edit the text of an `extended`-profile textarea.

## [0.2.1] — 2026-12-16

Textarea overlay fixes at pixel metrics, first surfaced by the
dangerous-writing jam (which carried a local vendor patch that this
release lets it drop).

### Fixed

- **Textarea frame no longer grows on every keystroke at pixel
  metrics** (tambor-8xq7): the frame wraps the TEXT box — sized from
  `bounds([label(text)])` — and the cursor/selection overlays are
  clamped to it; previously a focused cursor's character index leaked
  into the drawn root's width.
- **Textarea cursor/selection paint geometry is measure-driven**
  (tambor-av7k): new optional `overlayMetrics` prop
  (`{ measure, lineHeight }`); the cursor sits at
  `x = measure(prefix of its line), y = lineIndex * lineHeight` and a
  selection renders one rect per touched line, each spanning that
  line's selected pixel range. Without the prop the historical cell
  geometry (1 char = 1 unit on one whole-text line) is unchanged.
  `overlayMetrics` must agree with the label measure's line geometry.

### Changed

- A focused cursor at the very end of the text no longer adds 1 to the
  textarea frame width — the frame is now exactly the text box (side
  effect of the tambor-8xq7 fix; the light variant's root can be 1
  unit wider than the text box while the caret sits at the right
  edge, since it has no padding to absorb the 1-unit caret).

## [0.2.0] — 2026-11-24

Five weeks of corpus work since 0.1.0: keyed DOM reconciliation, the
runtime invalidation stream, the docs site, and the first outside bug
report (GH#1) fixed.

### Added

- **Keyed DOM reconciliation** (add-keyed-dom-reconciliation): the
  `keyed()` declaration, a pure reconcile plan consumed by the render
  backend, splice ordering across positions, `createSelector` keyed on
  the picked slice, and the by-key state-path navigator with
  exactly-one loud addressing.
- **Runtime invalidation stream** (add-runtime-invalidation): a
  `ChangeSet`/`DispatchCommit` publication per dispatch, `App.subscribe`
  with unsubscribe and same-frozen-commit delivery order, painter
  identity short-circuit and per-child DOM reuse, lane-aware draw
  boundary (lane-only batches transform-draw the cached tree).
- **Gallery inspector** (`?debug=1`): a read-only host-DOM panel with
  the live JSON-safe state and a bounded log of every dispatched
  commit — sequence, intents, ChangeSet kind.
- **Mount-boundary frame coalescing** with mode opt-out and flush
  (tambor-bva).
- **`cellScale` option on the real-DOM path** (GH#1 — first external
  report).
- **New components**: canvas layer (data by reference, identity-keyed
  raster cache), virtual list (pure offsets geometry, windowed draw),
  bounded-series ring buffer, identity-keyed subtree memo, worker-effect
  (typed envelope, `WorkerLike` client, validated replies), spatial
  hit-test index, interaction-lane drag overlay.
- **Textarea editing model**: pure buffer state with cluster
  moves/deletes, selection extend/collapse/select-all, word rules,
  vertical movement, multi-line hit-test, undo/redo timeline, mobile
  bridge keys and forward delete.
- **Notebook example app**: core model, worker evaluator with kill
  switch, gallery registration.
- **Docs site** at `/docs/` on Pages: corpus-generated reference pages,
  curated guides with compiled samples, live demo embeds, scrollytelling
  showcase, keyboard-operable responsive nav.
- **SPA delivery**: minified chunked demo build, PWA shell, `?demo` boot
  selection, `?debug` snapshot seams.
- **Bench suite**: playwright harness with raw-JSON results and bench
  apps B1–B8 (keyed-table, TodoMVC, 200-field form, turtle-20k,
  time-travel-10k, save-restore-5k, dashboards, review-faults) plus
  streaming variants, with scenario floors.
- **Bombadil exploration suite**: pinned properties with visual
  invariant audits (contrast floors, clipping) on a nightly lane.
- **CI gates**: full-strict `tsc` typecheck and a playwright e2e smoke
  gate on pinned Chromium.

### Changed

- **Light-scheme accent darkened `[0, 0.48, 1]` → `[0, 0.42, 1]`**: the
  white selected-row label now meets the WCAG AA 4.5:1 text floor
  (was 4.02:1). The dark-scheme accent was deepened earlier for the
  same reason. (tambor-bc2)
- Inactive toggle options and the select no-selection ink moved to the
  accessible muted gray (tambor-71u).
- Buttons floor at 44 px per axis on touch devices (tambor-8cu).
- The render cache evicts FIFO instead of LRU bump-on-hit.
- The DOM backend threads text ink and fill color to spans, and the
  drawn root is sized to the drawn extent per draw.

### Fixed

- Input hardening: modifier keys, `preventDefault`, pointer
  capture/cancel, drag-vs-hover disambiguation, IME text; wheel events
  forward to the corpus router; input events listen on the drawn root so
  real buttons receive events.
- The service worker's install-time cache prune is scoped to
  `CACHE_PREFIX` (tambor-ilc).
- Keyed array index-paths carry their full structural chain through
  wrapper painters (tambor-4ny).
- The logo worker is emitted as a bundled asset (Pages 404) and the
  interpreter guards loop budget, non-finite coords and unspaced
  operators; re-render after async applies (logo Run stuck at 0/0).
- Demo embeds draw over the drawn slot (not the mount surface) and the
  docs entry self-boots (the live page was blank chrome).
- The `request-focus` effect is registered and focus state is exposed
  in the view ctx.
- Opening the package no longer emits the docs site into the npm
  tarball.

[0.2.0]: https://github.com/charly-vibes/tambor/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/charly-vibes/tambor/releases/tag/v0.1.0
