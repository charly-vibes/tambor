---
id: effect.dispatch
kind: intent
statement: "WHEN a handler returns effects THE dispatcher SHALL apply them in order against the state and then trigger exactly one repaint."
---

# effect.dispatch

## Purpose

Port of membrane's effect registration, `dispatch!`, `default-handler` and `make-app`. Effects are typed data: `["update", path, fn, ...args]`, a member of the Effect union in typing.model. A registered effect is a function of the effect context and the effect's arguments that returns follow-up effects, so effects compose (`counter-increment` returns `[["update", path, inc]]`). `dispatch` is overloaded in the original: a bare keyword is a single effect, a sequence of effects is a batch, and `type, ...args` is one effect. Under the default strict profile an unknown type or a builtin path miss throws; under the membrane profile an unknown type is logged through `tap>` and returns nil, and it never throws. A dispatch is a transaction: it commits once or leaves nothing behind. `make-app` accepts an initial state or an atom and an optional handler, wraps the handler to skip empty or nil batches, and returns a view function.

## Constraints

| id | kind | expr | traces_to |
|----|------|------|-----------|
| effects_are_data | invariant | an effect is a plain array whose first element is its type, and its arguments are JSON-serialisable except update functions | [[effect.dispatch]] |
| ordered_application | invariant | effects in a batch are applied strictly in order | [[effect.dispatch]] |
| builtin_update | invariant | update(path, f, ...args) replaces the value at path with f(old, ...args) | [[effect.dispatch]] |
| builtin_set_get_delete | invariant | set stores a value at path, get returns the value at path, and delete removes it | [[effect.dispatch]] |
| dispatch_overloads | invariant | dispatch accepts a single effect type, a single effect with args, or a sequence of effect vectors | [[effect.dispatch]] |
| unknown_effect_skipped | invariant | under the membrane profile an unknown type is reported and skipped and the rest of the batch still runs, and under the default strict profile it throws before any effect applies | [[effect.dispatch]] |
| compose_via_dispatch | invariant | a registered effect returns follow-up effects as data, expanded breadth-first within the same transaction, and receives no dispatch function | [[effect.dispatch]] |
| registry_global | invariant | make-app takes the app's effects maps, rejects a type present twice, and resolves dispatched types only against that app's own registry; there is no global registry, and a registered effect stays directly callable for isolated tests | [[effect.dispatch]] |
| args_captured_at_render | invariant | effect arguments are values captured when the handler returned, so add-todo then set next-todo-text to empty adds the text that was there at click time | [[effect.dispatch]] |
| empty_batch_noop | invariant | an empty or nil batch calls no handler and triggers no repaint | [[effect.dispatch]] |
| single_repaint | invariant | a batch triggers one repaint, scheduled on the next animation frame | [[effect.dispatch]] |
| handler_overridable | extension_point | an app may supply its own dispatch function for tests, undo history or an external store | [[effect.dispatch]] |
| make_app_state_forms | invariant | make-app accepts either a plain initial state or an atom-like cell, and uses the cell as given when it is one | [[effect.dispatch]] |
| container_size_injected | invariant | when the backend gives a container size it is placed in the context under the stretch container-size key before render | [[effect.dispatch]] |
| clipboard_effects | invariant | clipboard-copy and clipboard-cut write the string to the system clipboard through the backend | [[effect.dispatch]] |

## Model

### States

- `quiescent`
- `applying`
- `repaint_pending`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_receive | quiescent | applying | [[effect.dispatch.empty_batch_noop]] |
| t_applied | applying | repaint_pending | [[effect.dispatch.ordered_application]] |
| t_painted | repaint_pending | quiescent | [[effect.dispatch.single_repaint]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_data | unit | [[effect.dispatch.effects_are_data]] | random effects | JSON round-trip preserves effects with no function argument, and an update effect keeps its function by reference |
| p_order | unit | [[effect.dispatch.ordered_application]] | random batches of sets | final state equals sequential application |
| p_update | unit | [[effect.dispatch.builtin_update]] | random paths and fns | value at path equals f(old, ...args) |
| p_set_get_delete | unit | [[effect.dispatch.builtin_set_get_delete]] | random paths | set then get returns the value and delete then get returns undefined |
| p_overloads | unit | [[effect.dispatch.dispatch_overloads]] | the three call forms | all three apply the same effect |
| p_unknown | unit | [[effect.dispatch.unknown_effect_skipped]] | batch with an unknown type under the membrane profile | later effects still apply and nothing throws |
| p_compose | unit | [[effect.dispatch.compose_via_dispatch]] | counter-increment, which returns an update effect | dispatching it increments the number at the path |
| p_registry | unit | [[effect.dispatch.registry_global]] | an app with a one-entry effects map | dispatching its type applies it, it is directly callable, and a second app without the map reports the type as unknown |
| p_captured | unit | [[effect.dispatch.args_captured_at_render]] | button click with next-todo-text hello | state ends with a todo hello and next-todo-text empty |
| p_empty | unit | [[effect.dispatch.empty_batch_noop]] | empty batch | no repaint and no handler call |
| p_repaint | unit | [[effect.dispatch.single_repaint]] | batch of N effects | exactly one repaint is scheduled |
| p_override | unit | [[effect.dispatch.handler_overridable]] | custom dispatch | the custom function receives every effect |
| p_state_forms | unit | [[effect.dispatch.make_app_state_forms]] | plain state and cell | both run and the cell is shared not copied |
| p_container | unit | [[effect.dispatch.container_size_injected]] | resize to 320 by 640 | context holds that size at the next render |
| p_clipboard_effects | unit | [[effect.dispatch.clipboard_effects]] | copy hello | the backend clipboard receives hello |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated scenario;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_data

- **WHEN** random effects
- **THEN** JSON round-trip preserves effects with no function argument, and an update effect keeps its function by reference
- **VERIFIES** [[effect.dispatch.p_data]]

#### Scenario: p_order

- **WHEN** random batches of sets
- **THEN** final state equals sequential application
- **VERIFIES** [[effect.dispatch.p_order]]

#### Scenario: p_update

- **WHEN** random paths and fns
- **THEN** value at path equals f(old, ...args)
- **VERIFIES** [[effect.dispatch.p_update]]

#### Scenario: p_set_get_delete

- **WHEN** random paths
- **THEN** set then get returns the value and delete then get returns undefined
- **VERIFIES** [[effect.dispatch.p_set_get_delete]]

#### Scenario: p_overloads

- **WHEN** the three call forms
- **THEN** all three apply the same effect
- **VERIFIES** [[effect.dispatch.p_overloads]]

#### Scenario: p_unknown

- **WHEN** batch with an unknown type under the membrane profile
- **THEN** later effects still apply and nothing throws
- **VERIFIES** [[effect.dispatch.p_unknown]]

#### Scenario: p_compose

- **WHEN** counter-increment, which returns an update effect
- **THEN** dispatching it increments the number at the path
- **VERIFIES** [[effect.dispatch.p_compose]]

#### Scenario: p_captured

- **WHEN** button click with next-todo-text hello
- **THEN** state ends with a todo hello and next-todo-text empty
- **VERIFIES** [[effect.dispatch.p_captured]]

#### Scenario: p_empty

- **WHEN** empty batch
- **THEN** no repaint and no handler call
- **VERIFIES** [[effect.dispatch.p_empty]]

#### Scenario: p_repaint

- **WHEN** batch of N effects
- **THEN** exactly one repaint is scheduled
- **VERIFIES** [[effect.dispatch.p_repaint]]

#### Scenario: p_override

- **WHEN** custom dispatch
- **THEN** the custom function receives every effect
- **VERIFIES** [[effect.dispatch.p_override]]

#### Scenario: p_state_forms

- **WHEN** plain state and cell
- **THEN** both run and the cell is shared not copied
- **VERIFIES** [[effect.dispatch.p_state_forms]]

#### Scenario: p_container

- **WHEN** resize to 320 by 640
- **THEN** context holds that size at the next render
- **VERIFIES** [[effect.dispatch.p_container]]

#### Scenario: p_clipboard_effects

- **WHEN** copy hello
- **THEN** the backend clipboard receives hello
- **VERIFIES** [[effect.dispatch.p_clipboard_effects]]


### Requirement: App disposal closes the dispatch loop

A makeApp-backed app SHALL expose `dispose()`; after disposal a
dispatch SHALL change no state, publish no commit, and schedule no
repaint; a second `dispose()` SHALL be a no-op; and whatever
repaint-scheduling seam the app installed SHALL be dropped at dispose
so no further frame callback fires. Under the strict profile a
post-dispose dispatch SHALL also throw; under the membrane profile it
is a reported no-op.

#### Scenario: post-dispose dispatch is inert

- **WHEN** `dispose()` is called and a batch is dispatched afterwards
- **THEN** state, commit sequence and frame counters are unchanged

#### Scenario: dispose is idempotent

- **WHEN** `dispose()` is called twice
- **THEN** the second call changes nothing

#### Scenario: disposal drops the scheduler

- **WHEN** the app had a repaint scheduled and `dispose()` is called
- **THEN** no further repaint callback runs for that app

### Requirement: registry_global

Effects SHALL be registered per app: `makeApp` SHALL take an
`effects` map (plain `Record<effectType, EffectFn>`) or a list of such
maps, SHALL reject a list in which an effect type appears twice, and
SHALL resolve dispatched
effect types only against that app's own map — there SHALL be no
global effect registry, no global `defeffect` registration function,
and importing any module SHALL NOT register an effect. A registered
effect remains directly callable for isolated tests, and it composes
by returning further effects (compose_via_dispatch).

#### Scenario: p_registry

- **WHEN** an app is built with an effects map containing one entry
- **THEN** dispatching its type applies it, the function is directly
  callable with the same result, and a second app built without the
  map reports the type as unknown
- **VERIFIES** [[effect.dispatch.p_registry]]

#### Scenario: duplicate type throws at makeApp

- **WHEN** two maps in an effects list share an effect type
- **THEN** makeApp throws naming the colliding type and no app is
  created

#### Scenario: importing a component registers nothing

- **WHEN** a component module that exports an effect map is imported
  and an app is built without installing it
- **THEN** the module has registered nothing globally and the
  dispatcher reports the effect type per the active profile

### Requirement: compose_via_dispatch

A registered effect SHALL compose by RETURNING follow-up effects as
plain data — its signature SHALL be
`(ctx: EffectContext, ...args) => readonly Effect[] | void` — and the
dispatcher SHALL expand returned follow-ups breadth-first, in order,
within the same transaction; a registered effect SHALL NOT receive a
dispatch function. Expansion SHALL be capped at 1024 follow-up
expansions per dispatch (a runaway cycle throws naming the cycle in
both profiles).

#### Scenario: expansion is in-order and capped

- **WHEN** a batch mixes plain and effect-registering types and one
  effect returns its own type recursively
- **THEN** the plain effects apply in batch order and the runaway
  expansion throws naming the cycle

### Requirement: unknown_effect_skipped

Under `profile: "membrane"` an unknown effect type SHALL be reported
through the tap log and skipped, with the rest of the batch still
running (membrane quirk, preserved verbatim). Under the default
`profile: "strict"` an unknown effect type SHALL throw — BEFORE any
effect of the batch applies — naming the type, and a builtin path
miss in set/update/delete SHALL throw naming the path. A path miss is
a positional or key step that addresses nothing: an absent key or
index under delete, or an index outside 0..length under set and
update. Absent keys written by set and update are still created, and
a multi-location navigator matching nothing is not a miss. A custom
handler owns its own vocabulary: unknown types are judged by the
builtin default handler it delegates to.

#### Scenario: strict unknown throws before applying

- **WHEN** a batch `[["set", p, 1], ["frobnicate"]]` runs under the
  default strict profile
- **THEN** the dispatcher throws naming `frobnicate`, the state is
  unchanged, and no commit is published

#### Scenario: strict path miss throws naming the path

- **WHEN** a delete of an absent key, or a set at an index past the
  end of a sequence, runs under the default strict profile
- **THEN** the dispatcher throws naming the path and the state is
  unchanged

### Requirement: Batches are transactional

A top-level dispatch SHALL apply its full expanded batch against a
working copy of the state; on success it SHALL swap the copy in and
publish exactly one commit and one repaint request. On any failure the
state SHALL be unchanged, no commit SHALL be published, no repaint
SHALL be scheduled, and the error SHALL be re-thrown. The exception is a
`by-key` step that matches no element (`keyed-not-found`): under both
profiles the batch is refused the same way, but the error SHALL be given
to the app's `onMissingRow` (the tap log by default) instead of being
thrown. A custom dispatch owns its store, so there it is re-thrown.

#### Scenario: a stale batch is refused whole

- **WHEN** a batch holds a set and a delete of a row that is gone
- **THEN** neither applies and the host is told which row was missing

#### Scenario: throwing batch rolls back

- **WHEN** a batch applies a set and then an effect that throws
- **THEN** the state after the dispatch equals the state before it,
  the commit sequence is unchanged, and the error reaches the
  dispatcher caller

#### Scenario: success commits and repaints once

- **WHEN** an expanded batch of N effects (including follow-ups)
  completes successfully
- **THEN** exactly one commit with the final state and exactly one
  repaint request are published

#### Scenario: lane-only keeps its contract

- **WHEN** a lane-only batch is dispatched
- **THEN** it publishes its lane-only commit and schedules no repaint,
  as landed by add-runtime-invalidation

### Requirement: Deferred effects are observed top-level dispatches

An effect context SHALL expose `later(effects)` applying the effects as
a fresh top-level dispatch (own commit, own repaint) in FIFO order per
app after the current dispatch completes. Deferred effects queued
during a dispatch that does not commit SHALL be discarded. A dispatch
made while a top-level dispatch is running SHALL be deferred the same
way. There SHALL be no internal dispatch: state-changing effect
application outside a running top-level dispatch SHALL go through
`later`.

#### Scenario: async reply is observed

- **WHEN** a registered effect defers `["set", p, 42]` via
  `ctx.later` and the deferral runs
- **THEN** a new commit with increasing sequence is published and
  exactly one repaint is scheduled

#### Scenario: later queued during a rolled-back dispatch is cancelled

- **WHEN** a registered effect calls `ctx.later(X)` synchronously and
  a later effect of the SAME batch throws
- **THEN** the batch rolls back and `X` is dropped — the deferred
  queue created during a dispatch flushes only if that dispatch
  commits (a worker reply arriving after a completed dispatch is
  unaffected and runs normally)

#### Scenario: lane writes ride the transaction

- **WHEN** a batch mixes a lane effect and a state effect and the
  state effect throws
- **THEN** the state is rolled back AND the lane write of that batch
  is discarded — no interaction residue survives a failed dispatch

#### Scenario: later after dispose is inert

- **WHEN** `app.dispose()` is called and a deferred batch runs
  afterwards
- **THEN** state and commit sequence are unchanged (strict profile:
  the deferral throws)

### Requirement: Update functions may be refs

The `update` effect SHALL accept a ref in place of its function and SHALL
apply the function that ref names to the old value and any further
arguments.

#### Scenario: a named update

- **WHEN** `["update", path, ref]` is dispatched and the ref names
  logical not
- **THEN** the boolean at the path is flipped

#### Scenario: a named lane update

- **WHEN** `["lane", key, ref]` is dispatched
- **THEN** the lane value at the key is the named function of the old one

### Requirement: Uninstall works once

The removal `install` returns SHALL remove that installation only, and
calling it again SHALL do nothing.

#### Scenario: uninstall is idempotent

- **WHEN** a map is installed, removed, installed again and the first
  removal is called a second time
- **THEN** the second installation stays in place

### Requirement: Builtin names are reserved

`makeApp` and `install` SHALL refuse an effects map that names a builtin
type (`set`, `update`, `delete`, `get`, `lane`, `clipboard-copy`,
`clipboard-cut`), naming it.

#### Scenario: builtin names cannot be registered

- **WHEN** an effects map contains a builtin name
- **THEN** registration throws naming it

### Requirement: Deferral runaway is capped

The dispatcher SHALL run deferred dispatches in turn, not nested, and
SHALL stop after 1024 dispatches queued by deferred ones: it throws
naming the type, drops what is still queued and keeps the commits made.

#### Scenario: a self-deferring effect is capped

- **WHEN** an effect defers its own type
- **THEN** the dispatch throws naming the cap and the type, and later
  dispatches work

### Requirement: State stays plain data

Library code SHALL NOT write a function into application state. A drag in
progress SHALL be stored as a ref.

#### Scenario: state survives a clone during a drag

- **WHEN** a scrollbar drag is in progress and the state is replaced by
  its structured clone
- **THEN** the next pointer move scrolls as if it had not been replaced
