## MODIFIED Requirements

### Requirement: render_cached

An equal props map SHALL yield a cached render keyed by component
IDENTITY plus props — the cache SHALL NOT be shared between distinct
components regardless of their names — and redefining a component
SHALL reset only THAT component's cache, leaving every other
component's cached renders in place. (Membrane fidelity: membrane keys
its cache by the component's namespaced Var, which is identity; the
port's name string was the divergence this removes.)

#### Scenario: p_cache

- **WHEN** a component renders twice with an equal props map and is
  then redefined
- **THEN** the second render reuses the first, the redefinition
  clears that component's cache, and a differently-named component
  whose name collides never observes another component's cached
  render
- **VERIFIES** [[component.model.p_cache]]

#### Scenario: same-name components do not share renders

- **WHEN** two distinct components are both named `Row` and render
  different bodies for equal props maps
- **THEN** each call resolves its own body — neither observes the
  other's cached render

#### Scenario: redefinition is scoped

- **WHEN** component A is redefined while component B holds cached
  renders
- **THEN** A's cache is empty and B's cached renders are still served
