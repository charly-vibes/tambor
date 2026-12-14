# Add architecture guards

## Why

Every reliability defect found in the 2026-12-14 evaluation (unexportable
modules, app code shipping in the tarball, upward demo→library imports,
untyped API drift, CI/local gate skew) was invisible to the gates that
pass today:

- **No surface guard.** Nothing pins what `dist` exports; 108 of 174
  emitted modules are unreachable from any `exports` entry
  (`package.json` `exports`; probe `node -e "require('@charly-vibes/tambor/dist/components/textarea/textarea.js')"`
  → `ERR_PACKAGE_PATH_NOT_EXPORTED`), and nothing fails when that set
  drifts.
- **No packaging guard.** The 0.2.0 tarball carries 110 `examples/`
  entries and test bundles (`tar tzvf charly-vibes-tambor-0.2.0.tgz`;
  `tests/logo-worker.test.ts:56` writes `./dist/logo-worker-node.test.mjs`).
  `tools/pack-probe.sh` exists but does not enforce an allowlist.
- **No layer guard.** `tools/core-split-check.sh:11-12` only imports
  `dist/core.js` in Node; with `lib: ["ES2022"]` (no DOM) in
  `tsconfig.json` it passes trivially and cannot catch
  `views → spa/viewport` (`src/views/fit.ts:24`), `render → ui/ambient-theme`
  (`src/render/dom.ts:37`, `src/render/dom-painters.ts:34`), or the
  `ui ↔ components` cycle.
- **No state guard.** Module-level mutable state in library code
  (`src/effects/dispatch.ts:75`, `src/model/component-cache.ts:72`,
  `src/spa/focus.ts:36`, `src/views/nodes.ts:161`,
  `src/events/phase-timers.ts:82-92`, and others) has no detection.
- **CI ≠ local.** CI has no full `vitest run` and no `sad check`
  (`.github/workflows/ci.yml` gate job runs `ah check --run-tests`,
  pretender, testaruda exec, tsc, eslint — not the full suite);
  `justfile:47` describes itself as running `npm test`. Local installs
  have drifted from `versions.ddl.toml` (ah 0.13 local vs 0.12 pinned;
  pretender 0.13 vs 0.7), so local green does not predict CI green.

Guards must land BEFORE the changes that move code, so every later
change is checked by a failing-not-silent gate. This change is
behavior-preserving: no library behavior changes.

## What Changes

- An API surface snapshot (`tests/surface-snapshot.test.ts`) imports
  every `exports` entry from `dist/` (built by the test's beforeAll via
  `npm run build` into a temp outDir — never the repo `dist/`), asserts
  the exact exported name set per entry. Diff = deliberate surface
  change, updated in the same commit.
- A tarball allowlist: extend `tools/pack-probe.sh` to `npm pack` into
  a temp dir and diff the file list against `tools/pack-allowlist.txt`;
  any file outside the allowlist fails. Tests stop writing into
  `dist/` (bundle outputs move to a temp dir;
  `tests/logo-worker.test.ts:56` and the two sibling worker-node
  bundles).
- An import-layer rule: dependency-cruiser config
  (`.dependency-cruiser.cjs`) enforcing `core → (views|effects|events|model)
  → (render|components|ui) → (spa|docs|examples|interop)` with no
  upward or cross-layer edge; violation list starts from a committed
  ratchet baseline (`tools/layers-baseline.json`) and the gate fails on
  any NEW violation or on a baseline entry whose violation disappeared
  (ratchet only shrinks). `tools/core-split-check.sh` stays as a smoke
  check; the layer rule is the enforcement.
- A module-state lint in ratchet mode (`no-restricted-syntax` rule in
  `eslint.config.js` banning top-level `let`/`var` and top-level
  `new Map|Set|WeakMap` under library dirs (`src/` minus
  `examples|docs|spa/gallery`), with the same committed baseline +
  shrink-ratchet mechanism (`tools/module-state-baseline.json`).
  Flipping to hard error is `move-app-state-into-app`'s final task.
- CI parity: ci.yml gains a full `npx vitest run` step and a
  `sad check` step (matching lefthook pre-commit:46); a new
  `tools/check-versions.sh` verifies the installed gate-tool versions
  against `versions.ddl.toml` and fails on mismatch, run in CI before
  the gates and in a new lefthook pre-push step, so local and CI can
  never silently diverge.

## Non-goals

- No library behavior change, no export changes, no file moves — those
  are `separate-library-from-apps` and `consolidate-public-surface`.
- No fixing of the violations themselves: the ratchet baselines record
  today's violations; later changes shrink them.
- No new specodelic corpus rows for the guards (tooling, not library
  behavior).

## Impact

- Affected specs: `distribution-packaging` (ADDED requirements: surface
  snapshot gate, tarball allowlist gate). Read
  `openspec/specs/distribution-packaging/spec.md` — its constraints
  cover `esm_named_exports` and the subpath map; the guards enforce
  them mechanically.
- Affected code: `tests/surface-snapshot.test.ts` (new),
  `tests/logo-worker.test.ts` + `tests/notebook-worker-node.test.mjs` /
  `dist` writers (temp outDir), `tools/pack-probe.sh`,
  `tools/pack-allowlist.txt` (new), `.dependency-cruiser.cjs` (new),
  `tools/layers-baseline.json` (new), `tools/module-state-baseline.json`
  (new), `eslint.config.js`, `tools/check-versions.sh` (new),
  `lefthook.yml`, `.github/workflows/ci.yml`, `justfile`
  (`just guards` convenience target), `devDependency: dependency-cruiser`.
- Affected tests: the new snapshot and layer tests run in the normal
  vitest suite; pack and baseline checks are gate scripts.
- Dependencies: none; every later change in the plan depends on this.
- Risk: baseline ratchets can rot into permanently-green ignore lists —
  mitigated by the shrink rule (a baseline entry whose violation no
  longer exists FAILS the gate, forcing cleanup) and by each baseline
  living in `tools/` next to its gate script.
- Plan context: `docs/design/reliability-plan.md` (invariants I1–I6,
  change order) and beads `tambor-bvf`.
