---
id: app.runtime.invalidation
kind: intent
statement: "WHEN a dispatch commits THE app SHALL publish one immutable commit per dispatch and the DOM backend SHALL reuse the previous frame's tree only under identity and known-change guards."
---

# app.runtime.invalidation

## Purpose

Runtime invalidation (ticket tambor-fxq3, change add-runtime-invalidation):
the seam between dispatch and repaint. Every top-level dispatch publishes
exactly one immutable `DispatchCommit` carrying `previousState`, `state`,
a `ChangeSet` and a strictly increasing `sequence`, and a makeApp-backed
app exposes an additive `subscribe(listener)`. The DOM backend spends the
ChangeSet two ways: a whole-view short-circuit when the derived view is
identity-equal to the last drawn view, and per-child identity reuse when
rebuilding — both disabled on an `unknown` ChangeSet, so stale output is
impossible by construction. Published view graphs are immutable; reuse is
sound only under that contract. Draw instrumentation (derive/rebuild/draw
counters) rides the existing phase-timer seam, opt-in and zero-cost-off.

## Constraints

| id | kind | expr | traces_to | observes |
|----|------|------|-----------|----------|
| commits_published | invariant | every top-level dispatch publishes exactly one immutable DispatchCommit carrying previousState, state, a ChangeSet and a strictly increasing sequence starting at 1, after effects apply and before repaint scheduling; lane-only batches publish commits that schedule no repaint, and coalescing merges paints, never commits | [[app.runtime.invalidation]] |  |
| subscriptions | invariant | a makeApp-backed app exposes an additive subscribe(listener) returning an unsubscribe function; subscribe is optional on the shared App interface — apps built on other seams publish no commits and MAY omit it, subscribing to one is a documented no-op — and attaching listeners changes no dispatch, effect-ordering or repaint semantics | [[app.runtime.invalidation]] |  |
| painter_short_circuit | invariant | the DOM backend's draw skips the element-tree rebuild only when the incoming view is identity-equal to the last drawn view and no overlay, lane movement, ambient-scheme change or container-size change occurs, and otherwise rebuilds exactly as before — the short-circuit never fires on an unknown ChangeSet | [[app.runtime.invalidation]] |  |
| per_child_reuse | invariant | when building the element tree the DOM backend reuses the previous frame's DOM subtree only for a child whose Elem is identity-equal to the child at the same position in the previous frame, rebuilds every non-match including fresh-but-structurally-equal children, and reuses nothing on an unknown ChangeSet | [[app.runtime.invalidation]] |  |
| views_immutable | invariant | derived view graphs are immutable — building never mutates a published Elem — and the reuse mechanism is sound only under this contract | [[app.runtime.invalidation]] |  |
| draw_counters | invariant | the mount handle exposes opt-in derive/rebuild/draw counters on the existing phase-timer seam, the derive counter records an actual re-derivation so a cache-hit view call records none, and disabled counters execute no counter work on the dispatch/draw path | [[app.runtime.invalidation]] |  |

## Model

### States

- `collecting`
- `committed`
- `delivered`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_commit | collecting | committed | [[app.runtime.invalidation.commits_published]] |
| t_deliver | committed | delivered | [[app.runtime.invalidation.subscriptions]] |
| t_next_collect | delivered | collecting | [[app.runtime.invalidation.commits_published]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_known_paths | unit | [[app.runtime.invalidation.commits_published]] | a u-path built-in dispatch batch | the commit's ChangeSet is known with the touched paths and the commit exposes the prior and next state |
| p_unknown_conservative | unit | [[app.runtime.invalidation.commits_published]] | an unregistered custom effect through the default handler | the commit's ChangeSet is unknown with a reason |
| p_reentrant_queue | unit | [[app.runtime.invalidation.commits_published]] | a subscribe listener dispatching during commit delivery | the dispatch lands on a new commit with a strictly greater sequence and delivery never reenters the current listener pass |
| p_burst_commits | unit | [[app.runtime.invalidation.commits_published]] | 80 routed dispatches inside one stubbed animation frame | 80 commits with strictly increasing sequences are published and exactly one build-or-skip decision is made for the frame |
| p_same_commit | unit | [[app.runtime.invalidation.subscriptions]] | two listeners subscribed to one dispatch | both observe the identical frozen commit object in registration order |
| p_unsubscribe_stops | unit | [[app.runtime.invalidation.subscriptions]] | a listener unsubscribed, then another dispatch | the unsubscribed listener receives no commit and the other listener still does |
| p_throw_isolation | unit | [[app.runtime.invalidation.subscriptions]] | a throwing listener with a second listener registered after it | the second listener still receives the commit and the first error is re-thrown after the delivery pass completes |
| p_unsubscribe_snapshot | unit | [[app.runtime.invalidation.subscriptions]] | a listener unsubscribing another during a delivery pass | the in-flight pass is unchanged and the unsubscribed listener receives no commit from the next dispatch |
| p_noop_listener | unit | [[app.runtime.invalidation.subscriptions]] | an app carrying an attached no-op listener through its normal dispatch workload | the publishes and draw behavior equal an unsubscribed run |
| p_ops_noop | unit | [[app.runtime.invalidation.subscriptions]] | a makeOpsApp-backed app mounted on the ops wire | the mount attaches no commit hint, draws with the conservative unknown ChangeSet, and no commit is ever delivered |
| p_skip_identity | unit | [[app.runtime.invalidation.painter_short_circuit]] | a dispatch deriving a view identity-equal to the last drawn view with no overlay or lane movement | the draw is recorded with zero element-tree rebuilds |
| p_unknown_rebuilds | unit | [[app.runtime.invalidation.painter_short_circuit]] | an unknown ChangeSet frame whose derived view identity matches the last drawn view | the backend still performs a full rebuild |
| p_visible_reason | unit | [[app.runtime.invalidation.painter_short_circuit]] | a derive whose view identity changed | the backend rebuilds exactly once — a visible identity change is never suppressed by the short-circuit |
| p_stream_tail | unit | [[app.runtime.invalidation.per_child_reuse]] | appends into a memo-stable 1,000-row history of unkeyed children | only the changed tail rows' DOM mutates and every unchanged row keeps the same element references across frames |
| p_fresh_rebuilds | unit | [[app.runtime.invalidation.per_child_reuse]] | an unkeyed child Elem structurally equal to the previous frame's child at its position but fresh | the backend rebuilds that subtree — identity is the only positional reuse key |
| p_reorder_rebuilds | unit | [[app.runtime.invalidation.per_child_reuse]] | unkeyed children reordered, inserted mid-list or removed | affected positions rebuild conservatively — no keyed matching is attempted |
| p_unknown_no_reuse | unit | [[app.runtime.invalidation.per_child_reuse]] | a frame whose ChangeSet is unknown | no child subtree is reused for that frame |
| p_build_immutable | unit | [[app.runtime.invalidation.views_immutable]] | a build with reuse enabled over the library's deep-frozen Elem graph | the build completes without a mutation error and the drawn output matches a build of the same graph without reuse |
| p_counter_frame | unit | [[app.runtime.invalidation.draw_counters]] | counters enabled under a frame that coalesces into one identity-equal derive | the counters report one derive for the frame and zero rebuilds on the short-circuited path |
| p_counters_off | unit | [[app.runtime.invalidation.draw_counters]] | counters disabled across normal dispatches | the reads stay at their defaults, never throw, and draws still happen |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated test;
`ah sync` derives one contract per VERIFIES link. The per-child reuse
predicates (p_stream_tail, p_fresh_rebuilds, p_reorder_rebuilds) SHALL
scope their positional splice to children carrying no declared key;
children carrying a declared key additionally follow keyed sibling
matching per the app-keyed-dom-reconciliation capability.

#### Scenario: p_known_paths

- **WHEN** a built-in path-edit dispatch batch lands
- **THEN** the commit's ChangeSet is known with the touched paths and the commit exposes the prior and next state
- **VERIFIES** [[app.runtime.invalidation.p_known_paths]]

#### Scenario: p_unknown_conservative

- **WHEN** an unregistered custom effect runs through the default handler
- **THEN** the commit's ChangeSet is unknown with a reason
- **VERIFIES** [[app.runtime.invalidation.p_unknown_conservative]]

#### Scenario: p_reentrant_queue

- **WHEN** a subscribe listener dispatches during commit delivery
- **THEN** the dispatch lands on a new commit with a strictly greater sequence and no deadlock
- **VERIFIES** [[app.runtime.invalidation.p_reentrant_queue]]

#### Scenario: p_burst_commits

- **WHEN** 80 routed dispatches land inside one stubbed animation frame
- **THEN** 80 commits with strictly increasing sequences are published and exactly one draw is made for the frame
- **VERIFIES** [[app.runtime.invalidation.p_burst_commits]]

#### Scenario: p_same_commit

- **WHEN** two listeners are subscribed to one dispatch
- **THEN** both observe the identical frozen commit object in registration order
- **VERIFIES** [[app.runtime.invalidation.p_same_commit]]

#### Scenario: p_unsubscribe_stops

- **WHEN** a listener unsubscribes and another dispatch commits
- **THEN** the unsubscribed listener receives no commit and the other listener still does
- **VERIFIES** [[app.runtime.invalidation.p_unsubscribe_stops]]

#### Scenario: p_throw_isolation

- **WHEN** a subscribed listener throws while a commit is delivered and a second listener is registered after it
- **THEN** the second listener still receives the commit and the first error re-thrown after the delivery pass completes
- **VERIFIES** [[app.runtime.invalidation.p_throw_isolation]]

#### Scenario: p_unsubscribe_snapshot

- **WHEN** a listener unsubscribes another during a delivery pass
- **THEN** the in-flight pass is unchanged and the unsubscribed listener receives no commit from the next dispatch
- **VERIFIES** [[app.runtime.invalidation.p_unsubscribe_snapshot]]

#### Scenario: p_noop_listener

- **WHEN** a no-op listener is attached and the pinned state-equivalence workload dispatches
- **THEN** the final state and draw behavior equal the no-listener run
- **VERIFIES** [[app.runtime.invalidation.p_noop_listener]]

#### Scenario: p_ops_noop

- **WHEN** a makeOpsApp-backed demo app is mounted on the wire
- **THEN** no commit hint attaches, the draws carry the conservative unknown ChangeSet, and no commit is ever delivered
- **VERIFIES** [[app.runtime.invalidation.p_ops_noop]]

#### Scenario: p_skip_identity

- **WHEN** a dispatch derives a view identity-equal to the last drawn view with no overlay or lane movement
- **THEN** the draw is recorded with zero element-tree rebuilds
- **VERIFIES** [[app.runtime.invalidation.p_skip_identity]]

#### Scenario: p_unknown_rebuilds

- **WHEN** the frame's ChangeSet is unknown and the derived view identity matches the last drawn view
- **THEN** the backend still performs a full rebuild
- **VERIFIES** [[app.runtime.invalidation.p_unknown_rebuilds]]

#### Scenario: p_visible_reason

- **WHEN** the lane offset moves, the overlay appears, the ambient scheme flips, or the container resizes
- **THEN** the backend performs a full rebuild regardless of view identity
- **VERIFIES** [[app.runtime.invalidation.p_visible_reason]]

#### Scenario: p_stream_tail

- **WHEN** appends arrive into a memo-stable 1,000-row history of
  children carrying no declared key
- **THEN** only the changed tail rows' DOM mutates and every unchanged
  row keeps the same element references across frames (positional rule;
  keyed children follow app-keyed-dom-reconciliation)
- **VERIFIES** [[app.runtime.invalidation.p_stream_tail]]

#### Scenario: p_fresh_rebuilds

- **WHEN** an unkeyed child Elem is structurally equal to the previous
  frame's child at its position but is a fresh object
- **THEN** the backend rebuilds that subtree — identity is the only
  positional reuse key
- **VERIFIES** [[app.runtime.invalidation.p_fresh_rebuilds]]

#### Scenario: p_reorder_rebuilds

- **WHEN** unkeyed children are reordered, inserted mid-list, or removed
- **THEN** affected positions rebuild conservatively — this capability
  attempts no keyed matching (keyed matching is
  app-keyed-dom-reconciliation's scope)
- **VERIFIES** [[app.runtime.invalidation.p_reorder_rebuilds]]

#### Scenario: p_unknown_no_reuse

- **WHEN** the frame's ChangeSet is unknown
- **THEN** no child subtree is reused for that frame — keyed or unkeyed
- **VERIFIES** [[app.runtime.invalidation.p_unknown_no_reuse]]

#### Scenario: p_build_immutable

- **WHEN** a deep-frozen view graph is built with reuse enabled
- **THEN** the build completes without a mutation error and the drawn output matches a build of the same graph without reuse
- **VERIFIES** [[app.runtime.invalidation.p_build_immutable]]

#### Scenario: p_counter_frame

- **WHEN** counters are enabled under a frame that coalesces into one identity-equal derive
- **THEN** the counters report one derive for the frame and zero rebuilds on the short-circuited path
- **VERIFIES** [[app.runtime.invalidation.p_counter_frame]]

#### Scenario: p_counters_off

- **WHEN** counters are disabled
- **THEN** the reads stay at their defaults, never throw, and draws still happen
- **VERIFIES** [[app.runtime.invalidation.p_counters_off]]

### Requirement: Dispatch commits are published

Every top-level dispatch SHALL publish exactly one immutable
`DispatchCommit` — carrying `previousState`, `state`, a `ChangeSet`,
and a strictly increasing `sequence` that starts at 1 — after effects
apply and before repaint scheduling, and lane-only batches SHALL
publish commits that still schedule no repaint. Coalescing SHALL merge
paints, never commits.

#### Scenario: known change reports paths

- **WHEN** a dispatch applies a built-in path edit effect
- **THEN** the commit's ChangeSet is `known` with the touched paths and
  the commit exposes the prior and next state

#### Scenario: unannotated custom handler is conservative

- **WHEN** a dispatch applies a custom handler effect that reports no
  path annotations
- **THEN** the commit's ChangeSet is `unknown` with a reason and the
  next frame performs a full rebuild

#### Scenario: coalesced burst commits once per dispatch

- **WHEN** 80 dispatches arrive within one animation frame under
  coalescing
- **THEN** 80 commits with strictly increasing sequences are published
  and exactly one build-or-skip decision is made for the frame

#### Scenario: reentrant listener dispatch queues

- **WHEN** a subscribe listener dispatches during commit delivery
- **THEN** the dispatch lands on a new commit with a strictly greater
  sequence and delivery never reenters the current listener pass

#### Scenario: lane-only batch publishes without repaint

- **WHEN** a lane-only batch commits under coalescing
- **THEN** one commit publishes for the batch and it schedules no
  repaint

### Requirement: Application subscriptions

A makeApp-backed app SHALL expose an additive `subscribe(listener)`
returning an unsubscribe function; `subscribe` is optional on the
shared `App` interface — apps built on other seams (the ops-app wire)
publish no commits, so they MAY omit the member, and subscribing to
one is a documented no-op — and attaching listeners SHALL NOT change
dispatch, effect-ordering, or repaint semantics.

#### Scenario: same commit to all listeners

- **WHEN** two listeners are subscribed and one dispatch commits
- **THEN** both listeners observe the identical frozen commit object in
  registration order

#### Scenario: unsubscribe stops delivery

- **WHEN** a listener unsubscribes and another dispatch commits
- **THEN** the unsubscribed listener receives no commit and the other
  listener still does

#### Scenario: throwing listener is isolated

- **WHEN** a subscribed listener throws while a commit is delivered and
  a second listener is registered after it
- **THEN** the second listener still receives the commit and the first
  error is re-thrown after the delivery pass completes

#### Scenario: unsubscribe during delivery takes effect next commit

- **WHEN** a listener unsubscribes another listener during a delivery
  pass
- **THEN** the in-flight pass is unchanged and the unsubscribed
  listener receives no commit from the next dispatch

#### Scenario: no-op listener keeps contracts

- **WHEN** a no-op listener is attached and the pinned
  state-equivalence workload dispatches
- **THEN** the final state and draw behavior equal the no-listener run

#### Scenario: ops-app subscription is a documented no-op

- **WHEN** a makeOpsApp-backed demo app omits `subscribe` (or accepts a
  listener through its no-op surface)
- **THEN** the mount attaches no commit hint and draws with the
  conservative unknown ChangeSet, and no commit is ever delivered

### Requirement: Painter identity short-circuit

The DOM backend's `draw(view)` SHALL skip the element-tree rebuild when
the incoming view is identity-equal to the last drawn view and no
overlay, lane movement, ambient-scheme change, or container-size change
occurs, and SHALL otherwise rebuild exactly as today.

#### Scenario: unchanged view skips rebuild

- **WHEN** a dispatch derives a view identity-equal to the last drawn
  view with no overlay or lane movement
- **THEN** the backend records the draw but performs zero element-tree
  rebuilds

#### Scenario: unknown change forces rebuild

- **WHEN** the frame's ChangeSet is `unknown` and the derived view
  identity matches the last drawn view
- **THEN** the backend still performs a full rebuild (the
  short-circuit never fires on unknown changes)

#### Scenario: visible reason defeats short-circuit

- **WHEN** the lane offset moves, the overlay appears, the ambient
  scheme flips, or the container resizes
- **THEN** the backend performs a full rebuild regardless of view
  identity

### Requirement: Per-child identity reuse

When building the element tree, the DOM backend SHALL reuse the
previous frame's DOM subtree for a child whose Elem is identity-equal
to the child at the same position in the previous frame, and SHALL
rebuild any child that is not an identity match — including
fresh-but-structurally-equal children and any frame whose ChangeSet is
`unknown` — so unchanged memo-stable rows perform no DOM mutation
while stale output is impossible by construction.

#### Scenario: streaming append mutates only the tail

- **WHEN** appends arrive into a memo-stable 1,000-row history
- **THEN** only the changed tail rows' DOM is mutated and every
  unchanged row keeps the same element references across frames

#### Scenario: fresh-but-equal child rebuilds

- **WHEN** a child Elem is structurally equal to the previous frame's
  child at its position but is a fresh object
- **THEN** the backend rebuilds that subtree (identity is the only
  reuse key)

#### Scenario: reorder rebuilds conservatively

- **WHEN** children are reordered, inserted mid-list, or removed
- **THEN** affected positions rebuild — no keyed matching is attempted
  in this capability

#### Scenario: unknown change disables reuse

- **WHEN** the frame's ChangeSet is `unknown`
- **THEN** no child subtree is reused for that frame

### Requirement: Published views are immutable

The DOM backend SHALL treat derived view graphs as immutable — building
MUST NOT mutate any published Elem — and the reuse mechanism SHALL be
sound only under this contract.

#### Scenario: building never writes the view

- **WHEN** a deep-frozen view graph is built with reuse enabled
- **THEN** the build completes without a mutation error and the drawn
  output matches a build of the same graph without reuse

### Requirement: Draw instrumentation is opt-in and zero-cost-off

The mount handle SHALL expose opt-in derive/rebuild/draw counters on
the existing phase-timer seam, the derive counter SHALL record an
actual re-derivation (a cache-hit view call records no derive), and the
counters SHALL impose no measurable cost while disabled.

#### Scenario: counters attribute a coalesced frame

- **WHEN** counters are enabled and a frame coalesces N dispatches into
  one identity-equal derive
- **THEN** the counters report N commits, one derive, and zero rebuilds

#### Scenario: disabled counters cost nothing

- **WHEN** counters are disabled
- **THEN** no counter work executes on the dispatch/draw path

### Requirement: Per-child reuse requires an equal inherited paint context

The DOM backend SHALL reuse a previous frame's subtree (positional or
keyed match) only when the child's inherited paint context (ink,
stroke ink, with-style mode, stroke width) equals the context that
subtree was built under, and SHALL otherwise rebuild the child, so a
`known` frame renders what an `unknown` frame renders for the same
view. Identity is necessary but not sufficient for reuse.

#### Scenario: colour change under a stable child

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  child under a `with-color` whose colour differs from the previous
  frame's
- **THEN** the child is rebuilt and paints the new colour, matching
  the output of an `unknown`-ChangeSet rebuild of the same view

#### Scenario: style or stroke width change under a stable child

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  shape under a `with-style` mode or `with-stroke-width` value that
  differs from the previous frame's
- **THEN** the shape is rebuilt with the new mode or width

#### Scenario: unchanged context still reuses

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  child at the same position under a (possibly fresh) wrapper whose
  inherited paint context equals the previous frame's
- **THEN** the child's previous elements are reused with the same
  element references and no DOM mutation inside the subtree

#### Scenario: keyed move under a changed context

- **WHEN** identity-stable keyed rows are reordered in the same frame
  that their enclosing `with-color` changes colour
- **THEN** every row is rebuilt with the new colour, the container's
  child order equals the view order, and no element from the previous
  colour remains in the container
