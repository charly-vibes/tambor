# tambor reliability plan — shared contract for change authors

Goal (user): a more reliable architecture that is easier to use; target a BORING, FOOLPROOF system.
Source: evaluation + Rule-of-5 review (2026-12-14). Repo: /var/home/sasha/para/areas/dev/gh/charly/tambor

## Six invariants (each change implements some; each invariant ships WITH its guard)

| # | Invariant | Guard |
|---|---|---|
| I1 | No module-level mutable state in library code; the App owns registry, render cache, focus surface, measure fn, viewport, theme, lane | ESLint `no-restricted-syntax` banning top-level `let` and top-level `new Map/Set/WeakMap` in library dirs |
| I2 | Closed protocol: one Node union; event router table exhaustive with no silent fallback (unknown tag throws); `makeApp<S, E>` typed effects | `@ts-expect-error` type tests (typo effect, wrong payload, unknown tag); `satisfies` exhaustiveness |
| I3 | Effects are data-in/data-out (no `dispatch` callback); batches are transactional; async via `ctx.later(effects)`; no-op after dispose | property test: throwing batch leaves state, commits, frames unchanged |
| I4 | One public surface: `/core`, `/components`, `/dom` with `mount(document, el, app, { size })` accepting lib.dom `Document`; interop is a DataOps adapter over core, not a 2nd implementation | API surface snapshot test; README quickstart compiled in CI against the package name |
| I5 | Library package ships only library code; spa/docs/examples/bench live in workspace packages | tarball allowlist check (extend tools/pack-probe.sh) |
| I6 | Dependencies point downward only (core → components → dom/spa) | import-layer rule (dependency-cruiser or eslint import rules) in CI |

## Decision: strict by default, membrane opt-in
`makeApp({ profile?: "strict" | "membrane" })`, default `"strict"`. Precedent: textarea `profile` (src/components/textarea/textarea.ts:72-73).
Strict: unknown effect type throws (before any effect applies — batch is atomic); unknown node tag in router throws; path miss errors name the path.
Membrane: corpus-faithful quirks (unknown effect logged via tap and skipped). Membrane quirks stay testable under the profile; specs that encode them are MODIFIED to say "under profile membrane".
The decision belongs to change `make-effects-transactional` (it introduces `profile`); other changes reference it.

## Change set and order (ids are final; reference siblings by id)
1. `add-architecture-guards` — I4 surface snapshot, I5 tarball allowlist, I6 layer rule with a ratcheting allowlist of today's violations, CI/local parity (one pin source, full `vitest run` + `sad check` in CI), tests never write into dist/. Behavior-preserving.
2. `separate-library-from-apps` — I5 + I6 cleanup: move spa gallery/docs/examples/bench out of the library package into workspaces; fix upward edges (views/fit.ts:24 imports spa/viewport VIEWPORT; render/dom.ts:37 & render/dom-painters.ts:34 import ui/ambient-theme; render/primitives ↔ views/nodes split; interop/domhost belongs in render); move demo effects (effects/dispatch.ts:89-96 counter-increment/add-counter) to the counter example. Behavior-preserving for consumers. Depends on 1.
3. `move-app-state-into-app` — I1: per-app effect registry from effect maps (`makeApp({ effects })`; components export effect maps, e.g. hover `toggle` src/components/hover/hover.ts:197, select dropdown `select`; duplicate type throws at makeApp); delete global `defeffect`/`lookupEffect` (clean cutover); render cache keyed by component identity (WeakMap) owned per app — fixes name collision (model/component-cache.ts:67,104; component.ts:154 clear-on-redefine); focus surface (spa/focus.ts:37), measureOverride (views/nodes.ts:161), phase timers, viewport, theme become app/mount context; `app.dispose()`. Precedent: interop per-app `makeRegistry` (src/interop/seam.ts:27). Depends on 2.
4. `make-effects-transactional` — I3 + profile decision: registered effect signature becomes `(ctx, ...args) => readonly Effect[] | void` returning follow-up effects (composition by returned data, replaces compose_via_dispatch / internalDispatch at effects/dispatch.ts:293); batch expands then applies to a working copy, committed atomically (one commit, one repaint) or rolled back and the error re-thrown; `ctx.later(effects)` schedules a top-level dispatch after the current one (worker replies, timers) and is a no-op after `app.dispose()`; introduces `profile`. Fixes: probe R2/R3 (throwing batch left `a:2→a:3` with no commit) and run3 (async reply changed state with commits 1, frames 1). Depends on 3.
5. `close-view-protocol` — I2: single Node union (merge views/nodes.ts, render/primitives.ts, interop/views.ts vocabularies); router WIRES (src/events/dispatch.ts:120-130) exhaustive over wrapper tags + explicit leaf set, unknown tag throws (strict), today keyed/scale/rotate/scissor silently return [] (fallback at src/events/dispatch.ts:82-84; probes /tmp/tambor-r5/keyed.ts, wrappers.ts); BubbleNode/WrapNode join the union; `makeApp<S, E extends EffectMap>` typed effects & handlers; path builders; delete src/typing (0 importers in src; its dispatch crashes on a single effect and writes to a throwaway app). Depends on 4.
6. `consolidate-public-surface` — I4: subpaths `/core`, `/components`, `/dom`; `mount(document, el, app, { size })` accepting lib.dom Document (LANDED: `mount` takes the cast-free MountDoc/MountElement seam, and the fixed 300×300 mount viewport is gone — VIEWPORT is a gallery constant); interop becomes a DataOps adapter over core (delete interDispatch/makeOpsApp second dispatcher; seamUpdate takes ops src/interop/seam.ts:61-67; defui derives from parent path src/interop/defui.ts:29); one name per concept (3 `label`s, 2 `Handler`, 2 `Effect`, 2 `Path`); README quickstart + guides compiled against the package; README claims corrected ("fails at compile time", "model-checked", "real <button>s"). Depends on 5.
7. `fix-reuse-paint-context` — independent correctness fix: DOM identity reuse ignores inherited paint context (ink/style/strokeWidth) → stale colour under a changed `with-color` with a `known` ChangeSet (src/render/dom-reuse.ts buildChildWithReuse; claim "stale output impossible" at dom-reuse.ts:14-15; probe /tmp/tambor-eval-renderperf/probe2.ts T1). Reuse key must include the inherited paint context.

## Open, overlapping changes (cite; do not duplicate; state the interaction)
- add-resource-scopes (0/23): Scope + mount root scope + worker dispose. App.dispose (change 3) is minimal and becomes the owner a future app scope hangs on.
- add-render-scheduler (0/18): makeApp `installScheduler`; its "internal-dispatch no-repaint rule" disappears when change 4 removes internal dispatch.
- add-runtime-inspector (0/15), add-host-interoperability (0/20, `mountIsland`): must target the consolidated `mount` (change 6).
- add-runtime-invalidation, add-keyed-dom-reconciliation: complete but NOT archived; capability `app-runtime-invalidation` lives only in their change dirs.
- add-accessibility-model (0/8): a11y out of scope here.

## Authoring conventions (follow existing changes; read openspec/changes/add-resource-scopes and add-worker-reply-validation as models)
- Files: `openspec/changes/<id>/{proposal.md,design.md,tasks.md,specs/<capability>/spec.md}`. Write directly (existing changes have no .openspec.yaml).
- proposal.md: `# Title`, `## Why` (evidence with path:line), `## What Changes`, `## Non-goals`, `## Impact` (Affected specs / code / tests, Dependencies, Risk).
- design.md: `## Ground truth (verified against the worktree)` with path:line, `## Decisions` (each with alternatives rejected), `## Risks / Trade-offs`, `## Migration`.
- tasks.md: `# Tasks: <id>`, numbered sections, `- [ ] N.M Red: …` / `Green: …` / `Red→Green: …`; last section Verification: `ah check`, `openspec validate <id> --strict`, the guard for each invariant.
- Spec deltas: plain OpenSpec. Corpus specs in `openspec/specs/<cap>/spec.md` are specodelic tables + a single "Property coverage mirror" requirement. Repo convention for changing a corpus constraint: `## MODIFIED Requirements` with `### Requirement: <constraint_id>` (e.g. `registry_global`), body states the new rule with SHALL, then scenarios; a scenario that re-verifies an existing property carries `- **VERIFIES** [[<spec.id>.<p_id>]]` (see openspec/changes/add-demo-visual-polish/specs/view-model/spec.md). `openspec validate` prints an INFO "Archive would refuse…not found" for these — accepted repo convention. New behavior: `## ADDED Requirements` with descriptive names, SHALL, ≥1 `#### Scenario:` using **WHEN**/**THEN**. Removed behavior: `## REMOVED Requirements` with `**Reason**` and `**Migration**`.
- `openspec validate <id> --strict` MUST pass.
- Tone: evidence-first, terse. No marketing. Every claim about current code cites path:line you verified.
- Non-goals boilerplate the repo repeats ("No signals, no automatic dependency tracking … NOT-copy list") is fine to restate briefly.
