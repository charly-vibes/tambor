## MODIFIED Requirements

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
