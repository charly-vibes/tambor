## ADDED Requirements

### Requirement: portable_views_address_rows_by_key

Handlers in a portable (saved or transmitted) view SHALL address list
rows through the `by-key` path step, never by position, so a stale view
applies to the intended row or stops.

#### Scenario: stale view deletes the right row

- **WHEN** a portable view captured before a deletion dispatches its
  delete intent against the filtered list
- **THEN** the row matching the captured key is deleted, and a neighbour
  is never touched

#### Scenario: missing key stops cleanly

- **WHEN** the row matching a captured key no longer exists
- **THEN** the batch stops with a `keyed-not-found` error and — once
  effects are transactional — no effect in that batch has been applied
