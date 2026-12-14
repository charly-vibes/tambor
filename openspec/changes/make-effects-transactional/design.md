# Design: make-effects-transactional

## Ground truth (verified against the worktree)

- `applyEffect` (`src/effects/dispatch.ts:288-294`): lane first, then
  registry lookup, then `fn(internalDispatch, ...args)` — a registered
  effect's dispatches are applied "before it returns (no repaint)";
  anything else goes through the state handler
  (`deps.handler(deps.box.state, [effect], ctx)`) which mutates
  `deps.box.state` effect by effect, in place.
- The batch loop applies effects one at a time against live state;
  a handler throw therefore leaves prior writes applied and skips
  both commit publication and repaint scheduling (probe run.ts R2/R3,
  re-executed 2026-12-14).
- Unknown type: `tap(\`unknown effect type: ...\`)` and skip
  (`dispatch.ts:99-101`), corpus constraint `unknown_effect_skipped`
  ("logged through `tap>` and returns nil ... never throws").
- Commit stream (add-runtime-invalidation, complete/unarchived): one
  frozen commit per top-level dispatch containing a state effect;
  reentrant dispatch during delivery queues a new commit
  (`src/effects/commits.ts:160-224`); lane-only batches commit with a
  lane-only unknown ChangeSet and schedule no repaint.
- Worker replies call `dispatch` directly
  (`src/components/worker_effect/effect.ts:62-64`) → state changes
  outside the commit loop (probe run3.ts).
- Corpus effects that compose today: `counter-increment` =
  `dispatch(update, $num, inc)` (`dispatch.ts:89-96`, moved to the
  counter fixture by separate-library-from-apps), hover `toggle`
  (`components/hover/hover.ts:197-200`), numeric counter
  (`components/numeric/counter.ts:64,71`).

## Decisions

- **D1 Strict by default, `profile: "membrane"` opt-in.** The README
  names membrane the acceptance baseline and the corpus encodes its
  quirks as constraints; the user goal is a foolproof default. The
  textarea `profile` seam (`components/textarea/textarea.ts:72-73`,
  faithful vs extended) is the in-repo precedent for exactly this
  split. Rejected: strict-behind-a-flag-only (foolproof must be the
  path of least resistance); rejected: changing membrane semantics
  silently (breaks the acceptance baseline and every corpus row that
  pins it). The `unknown_effect_skipped` and path-silence constraints
  become profile-scoped; membrane profile keeps them verbatim and
  testable.
- **D2 Effects return data instead of receiving dispatch.** Required
  for atomicity: follow-ups must be collectable BEFORE any state
  moves, so the whole expanded batch can fail validation up front.
  Rejected: keeping the dispatch argument and snapshotting state per
  effect (structural sharing helps memory, not semantics — custom
  handlers still mutate via the handler seam, and rollback of
  handler-observed side effects is impossible either way, so the copy
  is about state, not about effects).
- **D3 One working copy per top-level dispatch.** `structuredClone`
  is NOT used (functions live in state under `update`); the copy is
  copy-on-write along the touched paths via the existing path ops
  (`setPath`/`updatePath`/`deletePath` already return new values — the
  dispatcher currently discards that purity by writing through
  `deps.box.state`). The batch composes `state' = f(f(state))`
  locally, swaps once. Custom handlers receive the working state and
  their result is part of the same swap.
- **D4 Expansion is breadth-first with a cap.** Follow-ups from one
  expansion round queue behind the round's remaining effects
  (in-order semantics preserved); a cap (1024 expansions per
  dispatch) throws naming the cycle — rejection can't be silent in
  strict, and membrane gets the same loud cap (a runaway loop is a
  programming error, not a quirk).
- **D5 `ctx.later` over a "top-level dispatch capability".** The
  review's recommendation ("hand effects a dispatch that becomes
  top-level after the sync scope") hides the boundary in a closure;
  `ctx.later(effects)` makes the boundary a named, testable API:
  deterministic ordering (FIFO per app), one queued dispatch per
  later-call batch, no-op after dispose. Rejected: auto-promoting
  post-await dispatches (implicit, untestable ordering).
- **D6 Worker client rides ctx.later.** The reply path resolves into
  `later` calls; the worker boundary keeps its typed-failure contract
  (components-worker_effect untouched semantically — its failure
  effects now become OBSERVED commits instead of silent state).

## Risks / Trade-offs

- Custom handlers receive working state; a handler that stashes a
  reference to it sees a state object that may be discarded on
  rollback. Mitigation: document that handler-observed state between
  dispatch start and commit is provisional; the corpus handler
  contract (`handler_overridable`) is unchanged in letter.
- Effects that captured `dispatch` today (todo example handlers,
  docs/dom) migrate mechanically to returned data or `ctx.later`.
- `later` during commit delivery composes with the landed
  queued-commit rule — pinned by a test to prevent reentry.

## Migration

- `(dispatch, ...args) => { dispatch([...]) }` →
  `(ctx, ...args) => [["update", path, fn]]`; async
  `dispatch(x)` → `ctx.later([x])`. Membrane profile is opt-in for
  consumers who want tap-and-skip; corpus rows stay green under that
  profile (the corpus test matrix runs both profiles for the
  profile-scoped constraints).
