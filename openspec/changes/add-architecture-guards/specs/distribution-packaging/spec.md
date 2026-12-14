## ADDED Requirements

### Requirement: Public surface is pinned by a snapshot test

The package SHALL carry a snapshot test that builds the library to a
temporary output directory, imports every entry declared in the
`exports` map, and fails when the set of exported names of any entry
differs from the committed expected sets — a surface change SHALL be
impossible without a same-commit snapshot update.

#### Scenario: added export fails the snapshot

- **WHEN** a barrel adds a named export and no snapshot update is
  committed
- **THEN** the snapshot test fails naming the entry and the added name

#### Scenario: snapshot builds outside the repo tree

- **WHEN** the snapshot test runs
- **THEN** the emitted build lands in a temporary directory and the
  repository `dist/` directory is never written by a test

### Requirement: The published tarball matches an allowlist

Packaging SHALL be enforced by a gate that packs the package into a
temporary directory, diffs the file list against a committed allowlist,
and fails on any file outside it — demo, fixture, and test-artifact
files SHALL NOT silently enter the tarball.

#### Scenario: stray file fails the pack gate

- **WHEN** a build output or fixture file joins the tarball and the
  allowlist does not name it
- **THEN** the pack gate exits non-zero naming the file

#### Scenario: allowlist removal is forced

- **WHEN** a file named in the allowlist no longer exists in the
  tarball
- **THEN** the pack gate exits non-zero until the stale allowlist
  entry is removed

### Requirement: Layer dependencies point downward only

An import-layer gate SHALL classify library modules into layers (core;
views, effects, events, model; render, components, ui; spa, docs,
examples, interop), reject any edge that skips layers upward, and
enforce a committed violation baseline that only shrinks — a new
violation fails the gate, and a baseline entry whose violation no
longer exists also fails the gate until the entry is removed.

#### Scenario: upward edge fails the gate

- **WHEN** a views-layer module imports a spa-layer module and no
  baseline entry covers the edge
- **THEN** the layer gate exits non-zero naming both files

#### Scenario: fixed violation forces baseline cleanup

- **WHEN** a baselined upward edge is removed from the code
- **THEN** the layer gate exits non-zero until the stale baseline
  entry is deleted

### Requirement: Module-level mutable state is baselined

A lint rule SHALL flag top-level mutable bindings (`let`/`var`) and
top-level `Map`/`Set`/`WeakMap` constructions in library directories,
with a committed baseline that only shrinks — new sites fail, cleared
sites force baseline cleanup — until the rule is flipped to hard error
by `move-app-state-into-app`.

#### Scenario: new module-level mutable fails

- **WHEN** a library module gains a top-level `let` binding outside
  the baseline
- **THEN** the lint gate exits non-zero naming the file and line

#### Scenario: baselined site is cleared

- **WHEN** a baselined mutable binding is removed or moved into the App
- **THEN** the lint gate exits non-zero until the stale baseline entry
  is deleted

### Requirement: Local and CI gates run the same pinned commands

CI SHALL run the full vitest suite and `sad check` alongside the
existing gate steps, and a version gate SHALL compare the installed
gate-tool versions against `versions.ddl.toml` in both CI and the
pre-push hook — a version skew SHALL fail both sides instead of
producing unmatched green runs.

#### Scenario: full suite runs in CI

- **WHEN** CI executes the gate job
- **THEN** `npx vitest run` and `sad check` run as steps alongside
  `ah check --run-tests`

#### Scenario: version skew fails the gate

- **WHEN** an installed gate tool's version differs from its
  `versions.ddl.toml` pin
- **THEN** the version gate exits non-zero in CI and in the pre-push
  hook naming the tool and both versions
