## MODIFIED Requirements

### Requirement: registry_global

Effects SHALL be registered per app: `makeApp` SHALL take an
`effects` map (plain `Record<effectType, EffectFn>`), SHALL reject a
map containing a duplicate effect type, and SHALL resolve dispatched
effect types only against that app's own map — there SHALL be no
global effect registry, no global `defeffect` registration function,
and importing any module SHALL NOT register an effect. A registered
effect remains directly callable for isolated tests, and it remains a
function whose first parameter is the app's dispatch, so effects
still compose by dispatching further effects.

#### Scenario: p_registry

- **WHEN** an app is built with an effects map containing one entry
- **THEN** dispatching its type applies it, the function is directly
  callable with the same result, and a second app built without the
  map reports the type as unknown
- **VERIFIES** [[effect.dispatch.p_registry]]

#### Scenario: duplicate type throws at makeApp

- **WHEN** an effects map contains the same effect type twice (two
  merged maps sharing a key)
- **THEN** makeApp throws naming the colliding type and no app is
  created

#### Scenario: importing a component registers nothing

- **WHEN** a component module that exports an effect map is imported
  and an app is built without installing it
- **THEN** the module has registered nothing globally and the
  dispatcher reports the effect type per the active profile

## ADDED Requirements

### Requirement: App disposal closes the dispatch loop

A makeApp-backed app SHALL expose `dispose()`; after disposal a
dispatch SHALL change no state, publish no commit, and schedule no
repaint; a second `dispose()` SHALL be a no-op; and whatever
repaint-scheduling seam the app installed SHALL be dropped at dispose
so no further frame callback fires. Throwing on post-dispose dispatch
under the strict profile is owned by `make-effects-transactional`;
until that change lands, the post-dispose dispatch is a reported
no-op.

#### Scenario: post-dispose dispatch is inert

- **WHEN** `dispose()` is called and a batch is dispatched afterwards
- **THEN** state, commit sequence and frame counters are unchanged

#### Scenario: dispose is idempotent

- **WHEN** `dispose()` is called twice
- **THEN** the second call changes nothing

#### Scenario: disposal drops the scheduler

- **WHEN** the app had a repaint scheduled and `dispose()` is called
- **THEN** no further repaint callback runs for that app
