# Portable handlers

## Why

State, effects and paths are plain data. Views are not: a function hides
in five places, so a view cannot be stored, sent, compared or replayed.

- Handlers on nodes: `on`, `button`, `wrapOn`, `onBubble`.
- Functions inside effects: `["update", path, fn]`.
- Predicates inside paths: `["filter", pred]`. Two renders build two
  different predicates, so such paths never compare equal.
- Label measures.
- State itself: a scrollbar drag stores its drag function under
  scroll-state (`src/app/top.ts`, `replaceStartScroll`). A saved or
  replayed state is broken while a drag is in progress.

A prototype converted counter, slider, hover, checkbox, select,
scrollview, textarea and todo. Each view went through JSON text and back
before every event. Over 36,000 random events in six apps the resulting
states matched the shipped code, with no function left in a view or in
state (shipped code left one in state in both scrollview and todo runs).

## What Changes

- **A ref is a function written as data**: `{ ref: "slider/slide",
  with: { min: 0, max: 50 } }`, a name plus the values it closes over.
  `defref(name, make)` gives the name its meaning.
- **A ref is accepted wherever a function is today**: handler, button,
  wrap, bubble and intercept; `update`; `filter`; `start-scroll`.
- **A handler that always answers the same may be its answer**:
  `on("mouse-down", [["delete", $todo]], x)`.
- **Closures keep working.** Portability is opt-in per app:
  `makeApp({ portable: true })` rejects a view holding a closure and
  names where it is. `closures(view)` gives the same list to tests.
- `toJson(view)` and `fromJson(text, host)` carry a view across; the host
  lends measures on arrival.
- **Every shipped component is portable**, enforced by a test. App
  authors may still use closures.
- **A canvas layer can be sent** as a drawing name plus a data id; the
  receiving side draws it.
- **List rows are addressed by id** (`by-key`), so a view older than the
  state cannot change the wrong item.
- The todo example is converted and gains row ids.

## Non-goals

- **Saving a whole app.** The view function that turns state into a view
  is still code. This change makes each view portable, not the function
  that derives it. Describing views as templates over state is a separate
  change that builds on this one.
- No expression language inside refs, and no serialized source code.
- No removal of closures, no change to event order or bubbling.
- No signals, no automatic dependency tracking, no mutable reactive
  state, no virtual DOM as a public abstraction, no JSX requirement, no
  implicit effects.

## Impact

- Affected specs: `event-model`, `effect-dispatch`, `state-paths`
  and `components-canvas_layer` (ADDED requirements). `interop-model` `functions_opaque` holds as
  written: a closure is still never inspected.
- Affected code: new `src/refs.ts`; `src/events/dispatch.ts`,
  `src/effects/dispatch.ts`, `src/effects/paths-core.ts`,
  `src/app/top.ts`, `src/ui/slop.ts`, `src/views/nodes.ts`,
  `src/components/textarea/edit.ts`; the eight
  converted modules. The prototype touched 20 files, about 180 lines
  added and 160 removed.
- **Visible change to intents**: component intents of the shape
  `["update", p, () => v]` become `["set", p, v]`, and drag intents carry
  a ref. In the prototype 11 existing tests failed for this reason: they
  call the function inside the intent, or look for `update` by name.
- **Interpreters must know `set`.** `applyTextareaIntents` handles
  `update` but passes `set` through, so a host using it alone would lose
  cursor moves. It gains `set`; third-party interpreters need the same.
- Type change: `Handler` becomes a union, so code that calls
  `node.handler(...)` itself must go through `fnOf`.
- Bundle: the docs shell grows by about 550 B gzipped and needs its
  recorded ceiling raised.
- Dependencies: after `move-app-state-into-app` (the ref registry belongs
  to the app, not the module) and `close-view-protocol` (same router
  lines). Refusing stale intents (tasks 5.3) also needs
  `make-effects-transactional`. In practice that lands first anyway:
  `close-view-protocol` is itself scheduled after it.
- Prior work: `portable-handlers.zip` in the artifacts of catitas
  conversation `b3a0372f` holds `prototype.patch` and the parity harness
  `parity.ts`. The prototype uses one global registry, which must not
  ship (design D6).
