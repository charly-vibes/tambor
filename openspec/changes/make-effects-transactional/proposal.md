# Make effects transactional

## Why

A dispatch is not atomic and async effects bypass the commit loop:

- A throwing effect leaves earlier effects applied, publishes no
  commit and schedules no repaint — subscribers disagree with state.
  Probe (`/tmp/tambor-eval-core/run.ts`, re-executed):
  `R2 state after throwing batch: {"count":0,"a":2} commits 1` then
  `R3 state: {"count":0,"a":3} commits 1` — `["set", a 2]` stayed
  applied after `["update", a, boom]` threw, and no commit recorded it.
- Registered effects receive the INTERNAL dispatch
  (`src/effects/dispatch.ts:293` `fn(internalDispatch, ...args)`), so
  any effect that dispatches asynchronously — the worker effect client
  resolves replies into `dispatch` calls
  (`src/components/worker_effect/effect.ts:62-64`) — changes state with
  no commit and no repaint. Probe (`run3.ts`): after an async reply,
  `state {"n":42} commits 1 frames 1` — state moved, nothing observed
  it.
- There is no way to opt into loud failure: an unknown effect type is
  logged via `tap` (`console.log`) and skipped
  (`src/effects/dispatch.ts:99-101`), per the membrane-faithful corpus
  constraint `unknown_effect_skipped`.

The strict-by-default decision (see design D1) resolves the
membrane-vs-foolproof conflict recorded in the review: strict is the
default; membrane quirks stay available and testable under an explicit
profile.

## What Changes

- `profile` option on `makeApp`: `"strict"` (default) or `"membrane"`.
  Strict: an unknown effect type throws BEFORE any effect of the batch
  applies; path misses in set/update/delete throw naming the path.
  Membrane: today's behavior — unknown types logged via `tap` and
  skipped, silent path semantics.
- Registered-effect signature changes to data-in/data-out:
  `(ctx: EffectContext, ...args) => readonly Effect[] | void`. An
  effect RETURNS follow-up effects (e.g. `counter-increment` returns
  `[["update", path, inc]]`); it no longer receives `dispatch`.
  Composition is by returned data, which is what makes batches
  expandable before any state moves.
- Transactional batches: the batch (user effects expanded with their
  returned follow-ups, breadth-first, cycle-guarded) applies to a
  working copy of the state; on success the copy becomes the state and
  exactly one commit + one repaint is published (commit semantics from
  add-runtime-invalidation unchanged — one commit per top-level
  dispatch); on failure NOTHING applies, no commit is published, no
  repaint is scheduled, and the error is re-thrown. `ordered_application`
  is preserved (expansion is in order); `empty_batch_noop` unchanged.
- `ctx.later(effects)`: the supported way to apply effects after the
  current dispatch (worker replies, timers). A `later` dispatch is a
  fresh top-level dispatch — own commit, own repaint, normal profile
  checks — and is a no-op after `app.dispose()`. The internal-dispatch
  no-repaint rule disappears: there is no internal dispatch anymore,
  which add-render-scheduler's spec anticipated (its "no change to the
  internal-dispatch no-repaint rule" clause becomes vacuous — noted in
  its Impact as the one line its archive should drop).
- The worker effect client's reply path switches from raw `dispatch`
  calls to `ctx.later` so async replies become observed top-level
  dispatches.

## Non-goals

- No change to builtin effect semantics (set/update/delete/get,
  clipboard), argument capture timing (`args_captured_at_render`),
  dispatch overloads, the lane, or the commit record shape.
- No scheduler changes (add-render-scheduler), no scope/cancellation
  (add-resource-scopes — `later` composes with scope disposal later,
  dispose no-op lands here via move-app-state-into-app's dispose).
- No router/node changes (close-view-protocol), no typed `makeApp<S,E>`
  (close-view-protocol owns typing).
- No state-manager API (undo/time-travel) — custom handlers remain the
  extension point (`handler_overridable`).

## Impact

- Affected specs: `effect-dispatch` (MODIFIED: `compose_via_dispatch`
  → composition by returned effects; `unknown_effect_skipped` →
  strict-throw default with membrane profile keeping tap-and-skip;
  `single_repaint` unchanged but now guaranteed atomic; ADDED:
  transactional batch, later dispatch, profile). Dependent corpus rows
  referencing `compose_via_dispatch` (rg: hover checkbox_toggle
  commentary, component specs' advisory references) re-checked with
  `spk graph`.
- Affected code: `src/effects/dispatch.ts` (applyEffect, batch
  expansion, working copy, profile), `src/effects/commits.ts` (no
  change expected — verified by tests), `src/components/worker_effect/
  effect.ts` + `client.ts` (reply → ctx.later),
  `src/components/{hover,numeric,select}` effect bodies (return data),
  barrel types (`EffectFn`).
- Affected tests: `tests/effect-dispatch.test.ts` (atomicity,
  later, profile matrix), worker_effect tests (reply → commit+repaint),
  component tests whose effects used the dispatch argument.
- Dependencies: `move-app-state-into-app` (per-app registry; dispose).
- Risk: expansion loops (an effect returning its own type forever) —
  mitigated by a depth/width cap that throws (strict) with the cycle
  named; `later` re-entrancy during commit delivery — rides the
  landed queued-commit rule (`commits.ts:160-224`).
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
