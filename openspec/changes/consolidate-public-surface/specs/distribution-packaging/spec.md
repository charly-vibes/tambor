## MODIFIED Requirements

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

## ADDED Requirements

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
