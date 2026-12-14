# Tasks: add-architecture-guards

## 1. Surface snapshot (I4)

- [ ] 1.1 Red: `tests/surface-snapshot.test.ts` builds to a temp
      outDir in beforeAll (`tsc -p tsconfig.build.json --outDir`),
      imports each `exports` entry, and fails with a diff of
      expected-vs-actual exported names (seed the expected set from
      today's emitted surface).
- [ ] 1.2 Green: the snapshot passes on the current surface; the
      expected sets are committed literals in the test file.
- [ ] 1.3 Pin: temporarily adding an export in a scratch build fails
      the snapshot with a one-line diff (verified manually, then
      reverted).

## 2. Tarball allowlist (I5)

- [ ] 2.1 Extend `tools/pack-probe.sh`: `npm pack --pack-destination
      <tmp>`, list contents, diff against `tools/pack-allowlist.txt`;
      exit non-zero on any extra or missing file.
- [ ] 2.2 Author the allowlist to match exactly what `npm pack`
      produces at HEAD, minus only what THIS change removes (the
      `dist/*-node.test.mjs` test bundles) — the gate MUST be green
      when this change lands. The `examples/`, `typing/` and
      `fixture_todo` exclusions become real in
      `separate-library-from-apps`, which shrinks the allowlist in the
      same commit as its moves (its task 5.1) — a deliberately-red
      shared gate in between would block all trunk work.
- [ ] 2.3 Move test bundle outputs out of `dist/`:
      `tests/logo-worker.test.ts:56` and the notebook/worker-effect
      sibling bundles build into a per-test temp dir.

## 3. Import-layer rule (I6)

- [ ] 3.1 Add `dependency-cruiser` devDependency; author
      `.dependency-cruiser.cjs` with layers
      `core → views|effects|events|model → render|components|ui → spa|docs|examples|interop`
      (downward-only, plus the intra-layer edges that exist today).
- [ ] 3.2 Generate `tools/layers-baseline.json` from the first run;
      gate script `tools/layers-check.sh` fails on a new violation OR
      on a baseline entry with no live violation (shrink rule).
- [ ] 3.3 Wire the check into `just guards` and CI (same command).

## 4. Module-state lint ratchet (I1, warn mode)

- [ ] 4.1 Add `no-restricted-syntax` (top-level `let`/`var`,
      top-level `new Map|Set|WeakMap`) scoped to library dirs in
      `eslint.config.js`; author `tools/module-state-baseline.json`
      (file:line:rule) and an eslint suppression shim that downgrades
      baselined sites to warnings while failing on unbaselined ones or
      on baselined-but-gone sites.
- [ ] 4.2 Document the flip-to-error as `move-app-state-into-app`'s
      acceptance criterion in that change's tasks (cross-reference).

## 5. CI/local parity

- [ ] 5.1 `tools/check-versions.sh`: reads `versions.ddl.toml`, runs
      each tool's `--version`, fails on mismatch (git-pinned adapters
      checked by rev where a version string is unavailable).
- [ ] 5.2 ci.yml: add `npx vitest run` step and `sad check` step;
      add the version check before the gate job; lefthook pre-push
      gains the same version check.
- [ ] 5.3 `justfile`: `just guards` = pack probe + layer check +
      version check; fix the `justfile:47` comment that claims CI runs
      `npm test` (it will, after this change).

## 6. Verification

- [ ] 6.1 Full suite green (`npx vitest run` — now also a CI step).
- [ ] 6.2 `ah check`, `openspec validate add-architecture-guards
      --strict` green.
- [ ] 6.3 Negative tests demonstrated once each: snapshot diff fires,
      allowlist diff fires, new layer edge fires, new module-level
      mutable fires, version skew fires — then reverted.
