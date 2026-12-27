## ADDED Requirements

### Requirement: Update functions may be refs

The `update` effect SHALL accept a ref in place of its function and SHALL
apply the function that ref names to the old value and any further
arguments.

#### Scenario: a named update

- **WHEN** `["update", path, ref]` is dispatched and the ref names
  logical not
- **THEN** the boolean at the path is flipped

### Requirement: State stays plain data

Library code SHALL NOT write a function into application state. A drag in
progress SHALL be stored as a ref.

#### Scenario: state survives a clone during a drag

- **WHEN** a scrollbar drag is in progress and the state is replaced by
  its structured clone
- **THEN** the next pointer move scrolls as if it had not been replaced
