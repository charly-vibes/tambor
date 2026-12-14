# Design: add-architecture-guards

## Ground truth (verified against the worktree)

- `eslint.config.js` is a flat config scoped to `src/**` + `tests/**`
  with three audit rules; no import restrictions exist today.
- `tools/core-split-check.sh` imports `dist/core.js` in Node and
  passes trivially: `tsconfig.json` sets `lib: ["ES2022"]` (no DOM),
  so nothing in `src` can reference DOM types even if it wanted to.
  The real layer violations are import-graph edges, not lib usage:
  `src/views/fit.ts:24` (`import { VIEWPORT } from "../spa/viewport.ts"`),
  `src/render/dom.ts:37` (`ambientScheme` from `../ui/ambient-theme.ts`),
  `src/render/dom-painters.ts:34` (`cssVarColor` from the same).
- Module-level mutable state in library code (grep
  `^let |^const \w+ = new (Map|Set|WeakMap)`, excluding examples/docs):
  `src/effects/dispatch.ts:75` (global effect registry),
  `src/effects/commits.ts:88` (`currentCollector`),
  `src/effects/ref.ts:191` (`dollarTable`),
  `src/events/group-index.ts:47` (`GROUP_INDEXES`),
  `src/events/phase-timers.ts:82-92` (counts + recording span),
  `src/model/component-cache.ts:72` (`renderCache`),
  `src/spa/focus.ts:36,43`, `src/spa/mount-wire.ts:38` (`drawnScheme`),
  `src/views/geometry.ts:156` (`BOUNDS_CACHE`),
  `src/views/nodes.ts:161` (`measureOverride`),
  `src/components/hover/hover.ts:63`, `src/components/worker_effect/client.ts:251`.
  A WeakMap keyed by live objects (`BOUNDS_CACHE`, `GROUP_INDEXES`) is
  memory-safe but still cross-app shared state; the baseline records it
  and `move-app-state-into-app` decides per entry.
- CI gate job (`.github/workflows/ci.yml:98-248`) runs: ah check
  --run-tests, pretender gate, testaruda init+exec, tsc, eslint, docs
  checks, scaffold-debt report, docs stamp gate. No `vitest run`; no
  `sad check` (lefthook pre-commit `lefthook.yml:46` has it).
- `versions.ddl.toml` is already declared "the single source of truth
  for the pins in .github/workflows/ci.yml" — but nothing verifies the
  locally installed versions against it (local ah is 0.13, pin is 0.12).
- Tarball contents: `tar tzvf charly-vibes-tambor-0.2.0.tgz` includes
  110 `examples/` entries, `typing/`, `fixture_todo`, and
  `dist/*-node.test.mjs` bundles; `tests/logo-worker.test.ts:56` writes
  `./dist/logo-worker-node.test.mjs` in beforeAll.

## Decisions

- **D1 Guard before move.** All guards land first so subsequent
  refactorings fail loudly instead of silently. Rejected: landing guards
  with each change (each change then argues about its own gate).
- **D2 dependency-cruiser over hand-rolled import parsing.** It reads
  tsconfig paths and resolves `.ts` specifiers; writing a parser was
  the rejected alternative (the evaluation's throwaway graph script
  exists but is not a maintained tool). `no-restricted-imports` alone
  cannot express "no edge from layer A to layer C" cleanly across 15+
  directories.
- **D3 Ratchet with shrink-fails-gate.** A baseline entry that no
  longer matches reality fails the gate. This is what stops a ratchet
  from becoming an ignore list. Rejected: percentage budgets (gameable,
  no forcing function).
- **D4 Snapshot against a temp build.** The surface test builds to a
  temp outDir (`tsc -p tsconfig.build.json --outDir <tmp>`) so tests
  never write into the repo `dist/`. Rejected: snapshotting source
  barrels (import graph ≠ emitted surface; `.d.ts` drift is exactly
  what bit consumers).
- **D5 Version check both sides.** `tools/check-versions.sh` runs in
  CI (before gates) and as a lefthook pre-push step. Rejected: docs-only
  pin policy (the drift already happened once; policy without a gate is
  how).
- **D6 module-state lint in ratchet mode, not error.** Flipping 13
  sites to app-owned state is `move-app-state-into-app`; erroring today
  would block every commit. The rule lands wired, baseline records the
  sites, the flip is that change's acceptance criterion.

## Risks / Trade-offs

- Surface snapshot makes every intentional export addition a two-file
  commit (code + snapshot). Accepted: that friction IS the guard.
- dependency-cruiser adds a devDependency and ~seconds to the suite.
- The baselines are new committed state; the shrink rule keeps them
  honest.

## Migration

- No consumer migration. Contributors run `just guards` (pack probe,
  layer rule, version check) locally; CI runs the same scripts, so
  local and CI execute identical commands from one pin file.
