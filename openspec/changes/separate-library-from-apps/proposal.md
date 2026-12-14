# Separate library from apps

## Why

About 47% of `src/` is app code — the SPA gallery, the docs site, the
example and bench scenes — and it ships in the npm tarball (110
`examples/` entries in `charly-vibes-tambor-0.2.0.tgz`) and pulls
library layers upward:

- `src/views/fit.ts:24` imports the demo constant `VIEWPORT` from
  `src/spa/viewport.ts` — the view layer depends on the demo shell.
- `src/render/dom.ts:37` and `src/render/dom-painters.ts:34` import
  `ambientScheme` / `cssVarColor` from `src/ui/ambient-theme.ts` — the
  paint layer depends on the demos' theme seam.
- The view-node vocabulary is split across layers:
  `src/render/primitives.ts:21-65` defines `rotate`/`scale`/`scissor`
  nodes that belong beside `src/views/nodes.ts`.
- Demo effect registrations sit in the core dispatcher
  (`src/effects/dispatch.ts:89-96`: `counter-increment`, `add-counter`
  run at import time despite `"sideEffects": false` in package.json).
- Example/fixture modules live inside library layers:
  `src/views/counter.ts`, `src/effects/counter.ts`,
  `src/ui/fixture_todo.ts` (fixture consumed by tests and the
  file-selector example, not by the library).

`add-architecture-guards` made these visible; this change removes them.
Behavior-preserving for consumers: no exported behavior changes, only
where code lives and what the tarball contains.

## What Changes

- `apps/` workspaces-style layout (plain directories, no npm workspaces
  machinery): `apps/gallery` (spa demo entry: `main.ts`, `gallery.ts`,
  `boot-selection.ts`, `inspector.ts`), `apps/docs` (`src/docs/**`),
  `apps/examples` (`src/examples/**` minus bench scenes),
  `apps/bench` (bench scenes from `src/examples/bench/**`;
  `benchmarks/run.mjs` updated to point there). The library keeps
  `src/spa/mount.ts`, `mount-wire.ts`, `focus.ts`, `viewport.ts`,
  `mount-debug.ts`, `mount-counters.ts` (public mount + its seams).
- Test fixtures move beside the tests that own them:
  `src/ui/fixture_todo.ts` and the counter example modules
  (`src/views/counter.ts`, `src/effects/counter.ts`) go to
  `tests/fixtures/`; `tests/example-counter.test.ts`,
  `tests/ui-mobile-*.test.ts`, `tests/tambor-core.test.ts` etc. update
  imports. The counter effect registrations move with the fixture.
- Upward edges fixed in the library: `ui/ambient-theme.ts` moves to
  `src/render/ambient-theme.ts` (it exists for the painters;
  `ui/theme.ts` stays in ui for the gallery); `render/primitives.ts`
  moves to `src/views/transforms.ts`; `views/fit.ts` takes the viewport
  as a parameter with the corpus default, and the gallery passes
  `VIEWPORT` explicitly.
- Corpus sync: the `counter_effects` constraint and `p_counter_effects`
  property move from `effect-dispatch` to `example-counter` (the
  implementations are example code, not dispatcher built-ins); `ah
  sync` re-derives contracts; the example-counter delta states the
  example module registers its own effects.

## Non-goals

- No npm workspaces, no package split, no `packages/` monorepo — one
  package root, `apps/` is convention plus tsconfig/build excludes.
- No export-map changes and no interop changes — that is
  `consolidate-public-surface`.
- No behavior change to fit/word-wrap: the default measure and viewport
  semantics stay byte-identical; the gallery keeps passing its values.
- No state-ownership changes (registry, render cache, focus) — that is
  `move-app-state-into-app`. This change only relocates them if their
  file moves (it does not).
- No scrollytelling move: `src/scrollytelling/` is spec'd
  (`scrollytelling-pin`) and stays library code.

## Impact

- Affected specs: `effect-dispatch` (REMOVED: `counter_effects`;
  property mirror loses `p_counter_effects`), `example-counter`
  (ADDED: the moved constraint/property, and that the example registers
  its own effects); `distribution-packaging` unaffected (allowlist from
  add-architecture-guards shrinks: examples/ and fixture entries leave
  the tarball — baseline ratchets must be cleaned in the same commit).
- Affected code: moves listed above; `tsconfig.build.json` excludes
  `apps/`; `tsconfig.json` typechecks `apps/`; `scripts/build-spa.mjs`
  entry points (`src/spa/main.ts` → `apps/gallery/main.ts`, demo
  workers → `apps/examples/...`), `tools/stage-pages.mjs`
  (`DOCS_ENTRY_POINT` → `apps/docs/main.ts`),
  `tools/gen_docs_content.py` output paths, `benchmarks/run.mjs`,
  eslint layer dirs, dependency-cruiser config (apps layer above
  library), import updates across tests.
- Affected tests: import-path updates; `tests/tambor-examples.test.ts`
  and example snapshot tests follow the moves; no behavior assertions
  change.
- Dependencies: `add-architecture-guards` (its baselines shrink here).
- Risk: import churn breaks a hidden consumer (docs content generation
  embedding example sources) — mitigated by `tools/check_docs_content.mjs`
  and the docs content tests, which run in CI; the layer gate catches
  any re-introduced upward edge.
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
