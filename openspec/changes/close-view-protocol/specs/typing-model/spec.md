## ADDED Requirements

### Requirement: Typed surface is the core API

The typed application API — `makeApp<S, E extends EffectMap>` with the
`S`-typed view and handlers, the app's discriminated effect union, and
the typed path builders — SHALL be provided by the core dispatcher and
path modules themselves, not by a side module; a separate typed
facade module SHALL NOT exist. The corpus type rows
(`dispatch_checked`, `effect_union`, `intercept_typed`,
`navigator_types`) SHALL be verified against the core API.

#### Scenario: type rows verify against the core

- **WHEN** the typing-model type tests run
- **THEN** they import only the core barrels (no side facade module
  exists) and pass, including the negative @ts-expect-error pins for
  an unknown effect type and a wrong effect payload

#### Scenario: the facade is gone

- **WHEN** the repository is searched for the former side typing
  module
- **THEN** no such module exists and no import references it
