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

### Requirement: A missing row is reported, not thrown

A batch with a `by-key` step that matches no element SHALL leave state and
lane unchanged, publish no commit and give the error to the app's
`onMissingRow` under both profiles. A custom dispatch owns its store, so
there the error SHALL be re-thrown.

#### Scenario: a stale batch is refused whole

- **WHEN** a batch holds a set and a delete of a row that is gone
- **THEN** neither applies and the host is told which row was missing
