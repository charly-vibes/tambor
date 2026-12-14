## ADDED Requirements

### Requirement: Example-owned counter effects

The counter example SHALL register its own effects — `counter-increment`
adds 1 to the number at the given path and `add-counter` appends 0 to
the list at the given path — exported as an effect map that an app
installs explicitly; importing the example module SHALL NOT mutate any
global registry.

#### Scenario: effects apply through the example's map

- **WHEN** an app installs the example's effect map and dispatches
  `counter-increment` at the num path, then `add-counter` at the nums
  path
- **THEN** num becomes 11 and nums becomes 0, 1, 2, 0 for the corpus
  state num 10 / nums 0, 1, 2

#### Scenario: importing the example is side-effect free

- **WHEN** the example module is imported and an app built without its
  effect map dispatches `counter-increment`
- **THEN** the dispatcher reports the unknown effect per its profile
  and no global registration exists to handle it

#### Scenario: p_counter_effects

- **WHEN** num 10 and nums 0, 1, 2 with the example's effects installed
- **THEN** num becomes 11 and nums becomes 0, 1, 2, 0
- **VERIFIES** [[example.counter.p_counter_effects]]
