# Portable handlers

## Why

Views are not data today.

- `Label.measure` is a function (`src/views/nodes.ts:19,91-94`); buttons
  and handler nodes carry closures (`ButtonNode.onClick?: Handler`,
  `HandlerNode.handler` — `nodes.ts:98-101,129`). A saved or transmitted
  view silently loses every handler: JSON drops functions, so a button
  renders fine and does nothing.
- The worst case is live state: a scrollbar drag stores the `barScrollf`
  closure INTO app state (`src/app/top.ts:50-61` `ScrollState.scrollf`,
  written from `src/components/scrollview/scrollbar.ts:69-79`), so state
  captured mid-drag cannot be serialized, replayed or inspected.
- Every capability that needs a view to leave the running program is
  blocked: agents authoring UI as data (the A2UI prototype demonstrated
  the demand end to end), save/fork/replay of an app, worker or server
  rendering, and inspection that shows what a button does.

Handlers-as-data was designed and prototyped in the 2025-12-25 session
with 36,000-random-event parity across eight converted component modules;
this change lands that design against the current tree.

## What Changes

- `defref(name, fn)`: a handler may be a **ref** — the view carries
  `{ ref, with }` data; behaviour is defined once and registered per app.
  Three forms coexist: effect list (constant answer), ref
  (event-dependent answer), closure (non-portable, still allowed for app
  authors).
- Per-app ref registry, plus a `portable: true` view option that fails
  early naming the closure's location instead of letting JSON drop it
  silently. The safety check must catch anything JSON would change —
  functions, `Map`/`Set` identity, `BigInt`, live objects — not just
  functions.
- Shipped components MUST be portable: an enforcement test walks every
  `src/components/*` view and fails if a component leaves its own closure
  in the view when the caller passed none. `canvas_layer` travels as a
  description — drawing name, size, data id — and the receiver redraws;
  layers without a name keep working but are reported non-portable.
- List rows are addressed by `by-key` (`src/effects/paths-walk-keyed.ts`,
  landed) rather than position, so a stale portable view cannot delete the
  wrong row. A missing key stops with `keyed-not-found`; refusing
  already-applied effects in that batch needs `make-effects-transactional`
  and is isolated to one task.
- The textarea interpreter gains the `set` op: its table
  (`src/components/textarea/edit.ts:90-123`) has no `set`, and unknown
  intents are externalized today — the op must exist for ref-encoded
  cursor effects.
- Handler `with` payloads are shared per list instead of repeated per row
  (the converted todo view reached 37 kB without sharing).

## Dependencies

- Lands after `move-app-state-into-app` (portable state must not fight
  app-owned settings) and `close-view-protocol` (portable views arrive
  from outside and must route through keyed/transformed hit-testing).
- `make-effects-transactional` is required only for the missing-key
  batch-refusal task.

## Impact

- Affected specs: `component-model` (handler forms, portability
  invariant), `state-paths` (by-key addressing for portable views).
- Affected code: `src/views/nodes.ts` (ref node), `src/model`
  (registry + serialization check), all `src/components/*` conversions,
  `src/app/top.ts` (scroll drag ref), `src/components/textarea/edit.ts`
  (`set` op), tests + parity harness.
- Non-goals: whole-app portability (the view-builder function stays code
  — view templates are a separate future design); making `portable`
  the default (revisited after the examples run with it).
