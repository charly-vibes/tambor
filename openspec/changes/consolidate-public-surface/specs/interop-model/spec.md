## ADDED Requirements

### Requirement: Interop apps ride the core dispatcher

A DataOps-bound app SHALL be a core App — per-app effect registry,
transactional dispatch, one commit stream — with ops translation
confined to the boundary; the interop layer SHALL NOT carry its own
dispatch loop, its own repaint scheduling, or its own registry
implementation.

#### Scenario: dispatch parity

- **WHEN** the same counter scenario runs as a core app and as an ops
  app with the identical effect map
- **THEN** both produce the same final state and the same commit count
