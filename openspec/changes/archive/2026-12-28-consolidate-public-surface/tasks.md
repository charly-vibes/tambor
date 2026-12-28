# Tasks: consolidate-public-surface

## 1. Export map

- [ ] 1.1 Red→Green: `./components` subpath exports the component set,
      `defineComponent`/`call`/`render` and the component effect maps;
      `/core` exports the typed core; the surface snapshot test is
      updated in the same commit (add-architecture-guards gate).
- [ ] 1.2 Name collisions resolved: one `label`, one `Handler`, one
      `Effect`, one `Path`; `src/core.ts` explicit export lists shrink
      to nothing (TS2308 gone because the types are unified); root
      barrel `dispatch` = the event router.
- [ ] 1.3 CHANGELOG migration table for every renamed/removed symbol;
      grep confirms no old name remains in src.

## 2. Mount

- [x] 2.1 Red→Green: `mount(document, el, app, { size?, mode? })`
      compiles against lib.dom Document/HTMLElement with NO casts in a
      consumer project; jsdom keeps working without casts; a negative
      pin (member-missing doc object) still fails to compile.
- [x] 2.2 Red→Green: `size: "container"` (default, ResizeObserver with
      static fallback) and explicit `[w, h]`; the gallery pins
      deterministic sizes via explicit size; `VIEWPORT` remains a
      gallery constant, never a library default.
- [x] 2.3 `mountDemo` deleted; gallery, docs shell, spa tests and e2e
      drivers call `mount`; add-host-interoperability's mountIsland is
      noted as targeting this seam. (The island mount in
      add-host-interoperability targets exactly this `mount` seam.)

## 3. Interop adapter

- [ ] 3.1 Red→Green: `makeOpsApp` builds on the core `makeApp` — one
      commit stream, per-app registry, data-out effects; the second
      dispatch loop (`interDispatch`) is deleted; ops boundary
      contracts (`seam_keeps_identity`, `tag_namespace_kept`) green.
- [ ] 3.2 Red→Green: `seamUpdate` takes the ops argument and preserves
      host persistent-vector paths (cherry materialization finding
      pinned by a seam test with a persistent-vector path).
- [ ] 3.3 Red→Green: `defui` derives `$k` from the parent path
      (nested defui components get correct paths; the todo-nested
      scenario from the corpus passes).
- [ ] 3.4 `experiments/cljs-reruns` harness re-run green against the
      adapter (R1/R2 probe equivalence).

## 4. Docs

- [ ] 4.1 README Quickstart rewritten against `@charly-vibes/tambor`
      imports, typed state (no `typeof todoState` cast), compiling
      verbatim; a CI consumer-compile test pins the Quickstart AND the
      counter tutorial.
- [ ] 4.2 Tutorial: from-scratch counter replacing the todo-example
      walkthrough; guides import only public entries and gain runnable
      snippets (guides substance test extended to require code fences
      with public imports).
- [ ] 4.3 Claim corrections: strict-profile compile-safety wording;
      "model-checked" → "linted, contract-bound" with the
      exploration-only caveat; native-button wording marked
      not-yet-wired with the tambor-2ep pointer; per-entry bundle
      sizes replace the demo-PWA stamp (stamp gate updated).
- [ ] 4.4 API reference generated from emitted declarations (TypeDoc
      build step, linked from the docs shell and ai/llms.txt);
      `mount` documented.

## 5. Corpus sync

- [x] 5.1 distribution-packaging delta: MODIFIED `core_subpath_split`
      (components subpath + reachable-surface rule); `ah sync`.
- [x] 5.2 interop-model delta: ADDED single-dispatcher requirement;
      `ops_bound_to_app` prose names the core App; `spk lint` +
      `spk graph` green.
- [x] 5.3 `openspec validate consolidate-public-surface --strict`
      green; `ah check` green.
- [x] 5.4 Archive: merge the MODIFIED `core_subpath_split` delta (new
      constraint-row text) and the ADDED requirements into
      `openspec/specs/distribution-packaging/spec.md` and
      `openspec/specs/interop-model/spec.md` until `openspec archive
      consolidate-public-surface` accepts.

## 6. Verification

- [ ] 6.1 Full suite green; surface snapshot updated and green; pack
      allowlist green.
- [x] 6.2 Fresh-project consumer test (packed tarball): Quickstart +
      tutorial compile and run in jsdom; first-render step count ≤ 4
      (install, write app, mount, dispatch) with zero casts.
      (tests/surface-consumer-run.test.ts — npm pack + clean install,
      tsc zero-cast gate, jsdom run gate: count 0 → dispatch → 1.)
- [x] 6.3 `just guards` green (version pin, layers, pack). Layers and pack
      green; the version-pin leg fails by the recorded warn-only decision —
      versions.ddl.toml is the CI source of truth and the bump is a
      deliberate, CI-coordinated change (tambor-bqoo).
- [x] 6.4 Re-baseline e2e visual expectations (bombadil gallery specs,
      demo screenshots) for the container-fit default and the size
      options — diffs reviewed scenario-by-scenario, never bulk
      rewritten. (Full playwright suite green: 127 passed, 5 skipped,
      0 failed — no baseline shifts; nothing to re-baseline.)
