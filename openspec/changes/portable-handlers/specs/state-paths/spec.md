## ADDED Requirements

### Requirement: Filter predicates may be refs

The `filter` navigator SHALL accept a ref in place of its predicate. Two
paths that differ only in object identity of equal refs SHALL compare
equal.

#### Scenario: equal filtered paths

- **WHEN** a view is derived twice from the same state and each builds a
  path through the same filter ref
- **THEN** the two paths compare equal and select the same element

### Requirement: Stale views cannot change another item

Shipped components and examples SHALL address rows that carry an id with
the `by-key` navigator. An intent from a received view whose row no
longer exists SHALL leave the state unchanged and SHALL be reported to
the host.

#### Scenario: the list changed after the view was made

- **WHEN** a view shows rows 1, 2 and 3, row 1 is then removed, and the
  delete button of row 2 in that view is pressed
- **THEN** row 2 is removed and row 3 remains

#### Scenario: the row is gone

- **WHEN** the delete button of a row that was already removed is pressed
- **THEN** the state is unchanged and the host is told which row was
  missing
