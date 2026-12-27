## ADDED Requirements

### Requirement: Handlers may be data

Wherever the event model accepts a handler function it SHALL also accept
a ref (a name with optional data) or a list of intents. A ref SHALL
resolve through the app's own ref registry while the event is being
routed. A list SHALL be the handler's constant answer. Function handlers
SHALL behave as before.

#### Scenario: a ref answers like the function it names

- **WHEN** the same event reaches two equal views, one holding a closure
  and one holding a ref with the values that closure captured
- **THEN** both return the same intents

#### Scenario: a ref can decline an event

- **WHEN** a ref on the topmost element returns no intents for a pointer
  event and an element below also handles it
- **THEN** the element below receives the event

#### Scenario: an unknown name fails loudly

- **WHEN** an event reaches a ref whose name the app did not register
- **THEN** routing throws an error naming that ref

### Requirement: Views can be checked and carried

The library SHALL report every place where a view holds a value that JSON
would not preserve, except label measures, which the host lends. A view
with no such place SHALL behave identically after a JSON round trip.

#### Scenario: portable apps reject closures

- **WHEN** an app created with `portable: true` derives a view that holds
  a closure
- **THEN** it throws an error naming the closure's place in the view

#### Scenario: a round trip changes nothing

- **WHEN** random events are sent to an app whose view passes through
  JSON before each event, and to the same app without that step
- **THEN** both reach the same state after every event

#### Scenario: a received view cannot exceed its allow list

- **WHEN** a view is read with an allow list and names a ref or an effect
  outside it
- **THEN** reading fails and names what was refused

### Requirement: Shipped components are portable

A component shipped with the library SHALL NOT place in its view a value
that JSON would not preserve, except label measures and values its caller
passed in.

#### Scenario: portable input gives a portable view

- **WHEN** any shipped component is rendered with props that JSON
  preserves
- **THEN** the portability check reports nothing
