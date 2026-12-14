# Design: separate-library-from-apps

## Ground truth (verified against the worktree)

- App-code inventory (imports traced): `src/spa/main.ts` is the gallery
  entry (`scripts/build-spa.mjs:72`); `src/spa/gallery.ts` is imported
  by bench examples and e2e drivers; `src/docs/main.ts` is the docs
  entry (`tools/stage-pages.mjs:37`); `src/examples/**` holds todo,
  logo (with `worker.ts` esbuild entries, `scripts/build-spa.mjs:74-75`),
  notebook, file_selector, bench scenes.
- `src/ui/fixture_todo.ts` is imported by the file-selector example and
  six test files (`backend-render-canvas`, `theme-consumption`,
  `ui-mobile-*`) — a test fixture living in a library layer.
- `src/views/counter.ts` / `src/effects/counter.ts` are imported only by
  each other and tests (`example-counter`, `typing-strict`,
  `ui-mobile-touch`, `tambor-core`, `tambor-examples`).
- `src/effects/dispatch.ts:89-96` registers `counter-increment` and
  `add-counter` in the global registry at module import.
- The corpus spec `example-counter` already owns the counter
  acceptance behavior (`more_emits_increment`, `increment_applies`,
  `add_appends_zero`) — the effect implementations moving out of the
  dispatcher does not orphan it; `effect-dispatch`'s `counter_effects`
  row is the duplicate that must move.
- `ui/ambient-theme.ts` exports `ambientScheme` and `cssVarColor`
  consumed only by `render/dom.ts:37`, `render/dom-painters.ts:34` and
  the gallery/docs shells — it is the painters' palette seam living in
  the wrong layer.
- `tsconfig.build.json` currently includes `src/**/*.ts`; `npm run
  build` therefore compiles examples and docs into the published
  `dist/`.

## Decisions

- **D1 `apps/` directories over npm workspaces.** One package, one
  install, one vitest run; apps import the library by relative path and
  are excluded from the build. Rejected: `packages/*` workspaces (real
  monorepo machinery — publish plumbing, hoisting quirks — for a
  two-need split: "library" and "not library").
- **D2 fixtures go to `tests/fixtures/`, not `apps/`.** Their only
  consumers are tests and examples; putting them in apps would make
  tests import across the app boundary. The counter example modules
  used by BOTH tests and (indirectly) the corpus acceptance stay in
  tests/fixtures — the gallery does not render them (gallery demos are
  the bench scenes and todo, verified via `src/spa/gallery.ts`
  imports).
- **D3 ambient-theme moves down into `render/`, not up into context.**
  The minimal layer fix is relocation; threading theme through context
  is `move-app-state-into-app`'s decision (D-scope there). Rejected:
  parameterizing every painter call site now (large diff, no behavior
  gain yet).
- **D4 `fit` takes viewport as a parameter.** `VIEWPORT` (`300×300`,
  `src/spa/viewport.ts`) becomes an optional argument defaulting to the
  corpus value; the gallery passes it. Kills the views→spa edge without
  inventing a settings object.
- **D5 primitives move as `views/transforms.ts`.** They construct view
  nodes; the renderer keeping its own node constructors is the split
  being repaired. `close-view-protocol` will merge the vocabulary —
  the move does not pre-empt it (same module content, new path).

## Risks / Trade-offs

- Path churn across ~20 test files. Mechanical, verified by the suite.
- The corpus edit (`counter_effects` move) touches contracts: `ah sync`
  regenerates, and the affected contract rebinds to the moved
  `p_counter_effects` scenario. The contract-count stamp must stay
  accurate (docs stamp gate covers it).
- `apps/` code importing `src/` is legal one-way; the layer gate
  (dependency-cruiser, landed in add-architecture-guards) is updated to
  model `apps` as the top layer so the direction stays enforced.

## Migration

- Consumers: nothing (tarball only loses files the allowlist already
  excluded). Contributors: example and fixture imports change; `just
  guards` keeps enforcing the shrink rule on the pack allowlist and
  layer baselines in the same commit as the moves.
