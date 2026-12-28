---
id: distribution.packaging
kind: intent
statement: "WHEN the repository is released as an npm artifact THE package SHALL pack, install and import cleanly from a pristine consumer project at 0.x semver, so that the DOM-free core is separable from the DOM and SPA parts."
---

# distribution.packaging

## Purpose

Constraints derived from the interop spec's `esm_named_exports` invariant and
the tambor-y9d.1 brief: at HEAD the package was `"private": true` with no
exports map and no emitted declarations, so nothing could consume the library
outside the repo even though every invariant the corpus demands of a package
(named exports, exports map, no top-level side effects, shipped types) was
already satisfied by the source. The emitted artifact must keep those
invariants and add only packaging.

## Constraints

| id | kind | expr | traces_to |
|----|------|------|-----------|
| packable_metadata | invariant | package.json declares the package non-private at 0.x, carries a files allowlist limited to dist plus package metadata, and npm pack produces a charly-vibes-tambor-0.1.0 tarball containing only those files | [[distribution.packaging]] |
| declarations_emitted | invariant | tsc emit via the build config produces JavaScript and declaration files for the whole src tree, deriving solely from emit-side options, with every strict flag of the dev config inherited untouched and zero new build dependencies | [[distribution.packaging]] |
| clean_esm_import | invariant | installing the packed tarball into a pristine project resolves the root ESM entry and yields at least five named exports with no top-level side effects run at import | [[distribution.packaging]] |
| core_subpath_split | invariant | the exports map separates the DOM-free core subpath exporting model, paths, effect dispatch, events and layout, a components subpath exporting the component set, the component model and the component effect maps, and the spa and dom subpaths, every emitted module is reachable from at least one declared entry, and the core barrel imports no DOM-dependent module transitively | [[distribution.packaging]] |
| corpus_lint_current | invariant | the specodelic corpus linter exits zero on the deployed specs directory after the packaging change lands | [[distribution.packaging]] |

## Model

### States

- `unpacked`
- `packed`
- `published`
- `imported`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_pack | unpacked | packed | [[distribution.packaging.packable_metadata]] and [[distribution.packaging.declarations_emitted]] |
| t_publish | packed | published | [[distribution.packaging.corpus_lint_current]] |
| t_import | packed | imported | [[distribution.packaging.clean_esm_import]] and [[distribution.packaging.core_subpath_split]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_packable | unit | [[distribution.packaging.packable_metadata]] | npm pack in the repo root | the probe packs a charly-vibes-tambor-0.1.0 tarball and the clean project installs it |
| p_declarations | unit | [[distribution.packaging.declarations_emitted]] | the build config | npx tsc emits 83-plus js and 83-plus d.ts files and exits zero without flag changes |
| p_clean_import | unit | [[distribution.packaging.clean_esm_import]] | a pristine project importing the tarball | import of the root entry resolves with at least five named exports |
| p_core_split | unit | [[distribution.packaging.core_subpath_split]] | a pristine project importing the core subpath | the core entry resolves and exports more than the root gate floor while the dom subpath stays out of the core barrel |
| p_lint_green | unit | [[distribution.packaging.corpus_lint_current]] | the deployed specs corpus | the corpus linter exits zero |

## Requirements

### Requirement: Packaging gate mirror

Every property row SHALL be verified by exactly one dedicated runnable gate;
contract TOMLs bind each VERIFIES link to its command.

#### Scenario: p_packable

- **WHEN** npm pack runs in the repo root
- **THEN** the probe packs a tambor-0.1.0 tarball and the clean project installs it
- **VERIFIES** [[distribution.packaging.p_packable]]

#### Scenario: p_declarations

- **WHEN** the build config runs
- **THEN** npx tsc emits 83-plus js and 83-plus d.ts files and exits zero without flag changes
- **VERIFIES** [[distribution.packaging.p_declarations]]

#### Scenario: p_clean_import

- **WHEN** a pristine project imports the tarball
- **THEN** import of the root entry resolves with at least five named exports
- **VERIFIES** [[distribution.packaging.p_clean_import]]

#### Scenario: p_core_split

- **WHEN** a pristine project imports the core subpath
- **THEN** the core entry resolves and exports more than the root gate floor while the dom subpath stays out of the core barrel
- **VERIFIES** [[distribution.packaging.p_core_split]]

#### Scenario: p_lint_green

- **WHEN** the deployed specs corpus is linted
- **THEN** the corpus linter exits zero
- **VERIFIES** [[distribution.packaging.p_lint_green]]

### Requirement: Module-level mutable state is forbidden

A lint rule SHALL report as an error every top-level mutable binding
(`let`/`var`) and every top-level `Map`/`Set`/`WeakMap` construction in
library directories, with no warning downgrade. The only exemptions
SHALL be the carve-outs listed in the committed baseline: content-derived
memos over immutable data, constant lookup tables and opt-in
instrumentation, each with a rationale comment at its site. A listed
entry whose site is gone SHALL fail the gate, so the list only shrinks.

#### Scenario: new module-level mutable fails

- **WHEN** a library module gains a top-level `Map` that the carve-out
  list does not name
- **THEN** the lint gate exits non-zero naming the file and line

#### Scenario: documented carve-out is exempt

- **WHEN** a listed carve-out site is linted
- **THEN** it reports neither an error nor a warning

#### Scenario: cleared carve-out forces cleanup

- **WHEN** a listed binding is removed or moved into the App
- **THEN** the lint gate exits non-zero until the stale entry is deleted

### Requirement: core_subpath_split

The exports map SHALL separate the DOM-free core subpath (model, paths,
typed effect dispatch, events, layout), a components subpath (the
component set, the component model, and component effect maps), the
spa subpath (mount), and the dom subpath (backend + host adapter) —
every emitted module SHALL be reachable from at least one declared
entry (an unreachable module fails the surface snapshot gate), and the
core barrel SHALL import no DOM-dependent module transitively.

#### Scenario: components subpath resolves from a pristine install

- **WHEN** the packed tarball is installed into a pristine project and
  `@charly-vibes/tambor/components` is imported
- **THEN** the component set, the component model constructors and the
  component effect maps resolve, with no top-level side effects

#### Scenario: emitted modules are reachable

- **WHEN** the emitted module list is checked against the exports map
- **THEN** every module is reachable from a declared entry — the
  surface snapshot gate fails otherwise

### Requirement: The browser mount accepts a real document

The spa entry SHALL export `mount(document, el, app, options)` that
type-checks against the standard DOM `Document`/`HTMLElement` types
without casts, keeps the DOM-free core free of DOM types (the
structural host seams remain), accepts an explicit size or container
fit (never a fixed library default), and supersedes the demo-named
mount entry, which SHALL be removed.

#### Scenario: consumer mount compiles without casts

- **WHEN** a consumer project calls `mount(document, el, app)` under
  lib.dom types
- **THEN** it compiles with zero casts, and an options-less call fits
  the container

#### Scenario: explicit size stays deterministic

- **WHEN** `mount(document, el, app, { size: [300, 300] })` runs in a
  test environment without ResizeObserver
- **THEN** the backend container size is exactly 300×300

### Requirement: One dispatch implementation

The interop adapter SHALL dispatch through the core dispatcher — the
per-app registry, commit stream and effect model of the core — with
the DataOps seam as its only difference; a second dispatch
implementation SHALL NOT exist in the package, and the interop
boundary contracts (seam keeps identity, tag namespace kept) hold at
the translation boundary.

#### Scenario: ops apps publish core commits

- **WHEN** an ops app dispatches through the seam and a listener is
  subscribed
- **THEN** the listener observes core-shaped commits (frozen,
  sequenced) — identical to a core app's stream

#### Scenario: the second loop is gone

- **WHEN** the repository is searched for the former interop dispatch
  implementation
- **THEN** no such implementation exists and no module imports it
