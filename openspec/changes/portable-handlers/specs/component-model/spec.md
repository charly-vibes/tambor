## ADDED Requirements

### Requirement: handlers_may_be_refs

A component handler SHALL be expressible as a ref — a registered name
plus plain data (`{ ref, with }`) — and the dispatcher SHALL resolve it
to the same intents the equivalent closure produces for the same event.

#### Scenario: ref matches closure behaviour

- **WHEN** the same event stream runs against a view built with closures
  and the same view built with refs (JSON-round-tripped between events)
- **THEN** the resulting app states are equal after every event

#### Scenario: unregistered ref fails loudly

- **WHEN** a view carries a ref name the receiving app has not registered
- **THEN** dispatch fails with an error naming the ref, never a silent
  no-op

### Requirement: shipped_components_are_portable

Every component shipped in `src/components` SHALL NOT leave its own
closure in the view when the caller passed none, and a view marked
`portable: true` SHALL fail early — naming the offending path — when any
value JSON would change (functions, `Map`/`Set` identity, `BigInt`, live
objects) is embedded.

#### Scenario: enforcement test passes for shipped components

- **WHEN** the portability walk runs over every shipped component's view
- **THEN** no component-introduced closure is present in any produced view

#### Scenario: portable flag catches silent loss

- **WHEN** a portable view embeds a closure or a `Map`/`Set`/`BigInt` prop
- **THEN** construction fails naming the path, instead of JSON dropping
  it silently
