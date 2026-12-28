## MODIFIED Requirements

### Requirement: compose_via_dispatch

A registered effect SHALL compose by RETURNING follow-up effects as
plain data — its signature SHALL be
`(ctx: EffectContext, ...args) => readonly Effect[] | void` — and the
dispatcher SHALL expand returned follow-ups breadth-first, in order,
within the same transaction; a registered effect SHALL NOT receive a
dispatch function. Expansion SHALL be capped at 1024 follow-up
expansions per dispatch (a runaway cycle throws naming the cycle in
both profiles).

#### Scenario: p_compose

- **WHEN** the counter example's `counter-increment` effect (which
  returns an update effect for the num path) is dispatched at a
  number path
- **THEN** dispatching it increments the number at the path exactly as
  the composed update would
- **VERIFIES** [[effect.dispatch.p_compose]]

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

#### Scenario: p_unknown (membrane profile)

- **WHEN** a batch containing an unknown type runs under
  `profile: "membrane"`
- **THEN** later effects still apply and nothing throws
- **VERIFIES** [[effect.dispatch.p_unknown]]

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

## ADDED Requirements

### Requirement: Batches are transactional

A top-level dispatch SHALL apply its full expanded batch against a
working copy of the state; on success it SHALL swap the copy in and
publish exactly one commit and one repaint request. On any failure the
state SHALL be unchanged, no commit SHALL be published, no repaint
SHALL be scheduled, and the error SHALL be re-thrown.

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
