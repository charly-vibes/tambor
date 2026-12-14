# Tasks: separate-library-from-apps

## 1. App directories

- [ ] 1.1 Move the gallery: `src/spa/{main,gallery,boot-selection,inspector}.ts`
      → `apps/gallery/`; update `scripts/build-spa.mjs` entry points.
- [ ] 1.2 Move the docs shell: `src/docs/**` → `apps/docs/`; update
      `tools/stage-pages.mjs` (`DOCS_ENTRY_POINT`) and
      `tools/gen_docs_content.py` generated-output paths
      (`apps/docs/content/generated/`).
- [ ] 1.3 Move examples: `src/examples/**` → `apps/examples/`, bench
      scenes → `apps/bench/scenes/`; update `benchmarks/run.mjs`.
- [ ] 1.4 Update `tsconfig.build.json` (exclude `apps/`) and
      `tsconfig.json` (include `apps/` for typecheck); verify
      `npm run build` emits no example/docs modules and
      `npm run build:spa` still produces a working `demo-dist/`.

## 2. Fixtures out of library layers

- [ ] 2.1 Move `src/ui/fixture_todo.ts` → `tests/fixtures/`; update
      the six importing test files and the file-selector example.
- [ ] 2.2 Move the counter example modules
      (`src/views/counter.ts`, `src/effects/counter.ts`) →
      `tests/fixtures/counter/`; move the demo effect registrations
      (`counter-increment`, `add-counter`) out of
      `src/effects/dispatch.ts:89-96` into the fixture module. The
      fixture KEEPS its `defeffect` calls for now — the per-app
      effect-map install mechanism lands in `move-app-state-into-app`
      (task 1.3 converts this fixture); what moves here is only the
      registrations' home, out of the dispatcher module.
- [ ] 2.3 Update importing tests (`example-counter`, `typing-strict`,
      `ui-mobile-touch`, `tambor-core`, `tambor-examples`); the suite
      stays green with no assertion edits.

## 3. Upward edges

- [ ] 3.1 Move `src/ui/ambient-theme.ts` → `src/render/ambient-theme.ts`;
      update `render/dom.ts`, `render/dom-painters.ts` and the
      gallery/docs importers.
- [ ] 3.2 Move `src/render/primitives.ts` → `src/views/transforms.ts`;
      update render importers.
- [ ] 3.3 `src/views/fit.ts`: replace the `VIEWPORT` import with an
      optional parameter defaulting to the corpus value; the gallery
      passes `VIEWPORT` explicitly; ui-mobile fit tests pin the
      unchanged default behavior.

## 4. Corpus sync

- [ ] 4.1 `openspec/specs/effect-dispatch/spec.md`: remove the
      `counter_effects` constraint row, the `p_counter_effects`
      property row and the mirror scenario (delta: REMOVED).
- [ ] 4.2 `openspec/specs/example-counter/spec.md`: add the moved
      constraint (the example module registers its own effects; no
      dispatcher import side effect) and the `p_counter_effects`
      property + mirror scenario, preserving the predicate text.
- [ ] 4.3 `spk lint openspec/specs && spk graph openspec/specs` green;
      `ah sync` regenerates contracts; rebind the moved contract per
      the CONTRIBUTING loop; contract count stamp accurate.

## 5. Baseline cleanup (guards shrink rule)

- [ ] 5.1 Shrink `tools/pack-allowlist.txt`: the moved app/fixture
      files leave the tarball; delete their allowlist entries and
      verify `tools/pack-probe.sh` passes.
- [ ] 5.2 Shrink `tools/layers-baseline.json` for the fixed edges
      (views→spa, render→ui) and the moved violation sites; layer gate
      green with `apps` modeled as the top layer.
- [ ] 5.3 Shrink `tools/module-state-baseline.json` for
      `dispatch.ts:89-96` (registrations gone).

## 6. Verification

- [ ] 6.1 Full suite green (`npx vitest run`).
- [ ] 6.2 `npm run build` + `npm run build:spa` + Pages workflow dry
      check (build-spa output serves).
- [ ] 6.3 `ah check`, `ah sync --check`,
      `openspec validate separate-library-from-apps --strict` green.
- [ ] 6.4 `just guards` green (pack allowlist, layer rule, version
      check).
- [ ] 6.5 Archive: merge the REMOVED `counter_effects` delta into
      `openspec/specs/effect-dispatch/spec.md` (delete the constraint
      row, the `p_counter_effects` property row and its mirror
      scenario) and the ADDED delta into
      `openspec/specs/example-counter/spec.md` (constraint row +
      property row + mirror scenario, same VERIFIES link) until
      `openspec archive separate-library-from-apps` accepts. The
      example-counter import-purity scenario holds only once
      `move-app-state-into-app` lands — merge the example-counter side
      after that change.
