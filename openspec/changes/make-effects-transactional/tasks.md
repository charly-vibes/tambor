# Tasks: make-effects-transactional

## 1. Profile

- [x] 1.1 Red: strict (default) — dispatching an unknown effect type
      throws naming the type BEFORE any effect applies (state, commit
      count, frame count unchanged); a path miss in set/update/delete
      throws naming the path.
- [x] 1.2 Red→Green: `profile: "membrane"` — unknown type is logged
      via tap and the rest of the batch runs (pin the corpus
      `p_unknown` scenario under this profile); path misses keep
      today's silent semantics.
- [x] 1.3 The profile is a makeApp option, documented in the App
      options type; corpus profile-scoped constraints run their
      scenarios under both profiles in the test matrix.

## 2. Data-out effects

- [x] 2.1 Red→Green: registered-effect signature
      `(ctx, ...args) => readonly Effect[] | void`; `counter-increment`
      returns `[["update", path, inc]]`; hover `toggle` and numeric
      counter migrate; no registered effect receives dispatch.
- [x] 2.2 Red: an effect returning its own type recursively hits the
      expansion cap and throws naming the cycle (both profiles).
- [x] 2.3 Green: expansion is breadth-first and in-order — a batch
      `[[custom-note], [counter-increment, p]]` produces the same
      final state as today's sequential application (pin against
      `p_order` and `p_captured` scenarios unchanged).

## 3. Transactional batches

- [x] 3.1 Red: mirror of probe R2/R3 — a batch whose second effect
      throws (unknown type in strict; a handler throw; an update fn
      throw) leaves state, commit sequence and frame count exactly
      pre-dispatch; the error propagates to the dispatcher caller.
- [x] 3.2 Green: the expanded batch applies against a working state
      (copy-on-write path ops) and swaps once on success; exactly one
      commit + one repaint for the whole expanded batch (pin
      `p_repaint` unchanged).
- [x] 3.3 Red→Green: lane-only batches keep their landed contract
      (commit with lane-only unknown ChangeSet, no repaint); a batch
      mixing lane and state effects commits once for the state part
      and applies the lane part. On rollback the lane part of the same
      batch is discarded (lane rides the transaction — pinned by the
      spec scenario).
- [x] 3.4 A custom handler that throws mid-batch rolls the whole
      dispatch back (handler runs against working state; its partial
      writes are discarded with the copy).

## 4. ctx.later

- [x] 4.1 Red: mirror of probe run3 — a worker-style reply that calls
      `ctx.later([["set", p, 42]])` produces a NEW commit with
      increasing sequence and schedules exactly one repaint; today's
      silent state change is gone.
- [x] 4.2 Red→Green: later ordering is FIFO per app; a later call
      during commit delivery lands as a queued commit (never
      reenters the delivery pass); later during a dispatch applies
      after the current dispatch completes.
- [x] 4.3 Red→Green: `ctx.later` after `app.dispose()` is a reported
      no-op (strict: throws) — no state change, no commit.
- [x] 4.4 The worker effect client's reply path switches to
      `ctx.later`; the worker_effect suite (typed failures, supersede,
      validation) stays green with replies now observed as commits.
- [x] 4.5 Red→Green: a deferred effect queued during a dispatch that
      rolls back is discarded (the queue flushes on commit only); a
      worker reply arriving after a completed dispatch still runs.

## 5. Corpus sync

- [x] 5.1 effect-dispatch delta applied: MODIFIED
      `compose_via_dispatch` (composition by returned follow-up
      effects), MODIFIED `unknown_effect_skipped` (profile-scoped),
      ADDED transactional-batch and later-dispatch requirements;
      `p_compose` scenario re-expressed via returned data with the
      same VERIFIES link.
- [x] 5.2 `rg -l "compose_via_dispatch|unknown_effect_skipped"
      openspec/specs` — update referencing rows' prose (hover
      checkbox_toggle comment, component specs) to the new mechanism.
- [x] 5.3 `spk lint openspec/specs && spk graph openspec/specs` green;
      `ah sync`; contracts rebound; note for add-render-scheduler's
      archive: its "internal-dispatch no-repaint rule" clause is
      vacuous after this change (one-line task in its change dir is
      NOT edited — the note lives in this change's proposal Impact).
- [x] 5.4 Archive: merge both MODIFIED deltas into
      `openspec/specs/effect-dispatch/spec.md` — the
      `compose_via_dispatch` and `unknown_effect_skipped` constraint
      rows take the new text and the `p_compose` / `p_unknown` mirror
      scenarios keep their VERIFIES links — until `openspec archive
      make-effects-transactional` accepts (the validator currently
      refuses the header; merge AFTER move-app-state-into-app's
      effect-dispatch merge, in plan order).

## 6. Verification

- [x] 6.1 Full suite green, including worker_effect, spa-mount and
      component suites under both profiles where profile-scoped.
- [x] 6.2 Probes re-run: run.ts R2/R3 now show unchanged state and
      commit count on throw; run3.ts shows commits 2 frames 2 after
      the async reply.
- [x] 6.3 `ah check`, `openspec validate make-effects-transactional
      --strict` green.
