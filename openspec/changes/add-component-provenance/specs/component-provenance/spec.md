## ADDED Requirements

### Requirement: Rendered components record provenance

Rendering a component call to a non-nil object SHALL record for the
rendered root a provenance record holding `component` (the component
itself, not its name), `callSite` (the call's `$extra` path) and `paths`
(each declared prop key `k` mapped to its `$k` path). The record SHALL be
kept outside the node: a rendered node SHALL have the same keys and be
deep-equal to the node the body produced. Views built without rendering
a component call SHALL have no record.

#### Scenario: record carries component, call site and state paths

- **WHEN** a component declaring `checked` is rendered from a call
  passing `$checked` as the path to `todos[0].done`
- **THEN** its record names that component, `paths.checked` selects the
  `done` value from the state, and `callSite` is the path of that call's
  scratch state

#### Scenario: nodes are unchanged

- **WHEN** a component renders a label
- **THEN** the result deep-equals the label built directly and has no
  additional key

### Requirement: Provenance is exact under caching and reuse

A provenance record SHALL depend only on the component and its props
map. Rendering SHALL claim an object of its own for each render, never
the object the body returned, so that a node returned by more than one
component is attributed only along the calls that produced each
occurrence. A render served from the cache SHALL reuse the recorded root
and do no provenance work.

#### Scenario: shared constant node is not misattributed

- **WHEN** components `A` and `B` both return the same module-level
  rectangle
- **THEN** the root rendered by `A` reports only `A` and the root
  rendered by `B` reports only `B`

#### Scenario: pass-through keeps both components

- **WHEN** the whole output of component `Outer` is a call of component
  `Inner`
- **THEN** the rendered root reports the chain `Outer`, `Inner`

#### Scenario: a cached child under two parents

- **WHEN** components `P` and `Q` each contain a call of `C` with equal
  props, so both trees hold the same cached subtree
- **THEN** a hit inside it under `P` reports `P`, `C` and a hit under `Q`
  reports `Q`, `C`

#### Scenario: cache hit returns the recorded root

- **WHEN** a component renders twice with an equal props map
- **THEN** both renders return the identical object with the same record

#### Scenario: rebuilding keeps provenance

- **WHEN** a rendered root is resized with `setWidth` or rebuilt with
  `makeNode`
- **THEN** the rebuilt node reports the same chain

### Requirement: Hit test returns the component chain

`hitTest(view, pos)` SHALL return the topmost node at `pos`, the position
in that node's own frame, and the provenance records of every object on
the path from the view root to that node, outermost first; it SHALL
return `null` when nothing is at `pos`, and SHALL NOT call any handler.

#### Scenario: click in nested components

- **WHEN** a `TodoList` component renders two `TodoRow` components, each
  containing a `Checkbox` component, and `hitTest` is given a point
  inside the second row's checkbox
- **THEN** the hit node is that checkbox node, the chain is `TodoList`,
  `TodoRow`, `Checkbox` in that order, the `Checkbox` record's
  `paths.checked` selects the second todo's `done`, and its `callSite`
  differs from that of the first row's checkbox

#### Scenario: view without components

- **WHEN** the hit node was built without any component render
- **THEN** the hit reports an empty chain

### Requirement: Hit test geometry matches what is drawn and dispatched

The hit test SHALL map positions through `translate`, `scale`, `rotate`
and `scissor` as event dispatch does, SHALL treat `keyed` as transparent,
SHALL try later siblings first, SHALL NOT hit a `spacer`, and SHALL
return a pointer-kind `handler` or `wrap` node itself when `pos` is
within its bounds and none of its children is hit.

#### Scenario: point in a transformed and clipped frame

- **WHEN** a component's output sits under `translate` and `scale`
  inside a `scissor`
- **THEN** a point over its drawn area inside the clip reports the
  component with the position in the node's frame, and a point outside
  the clip returns `null`

#### Scenario: invisible click target

- **WHEN** a component renders a `mouse-down` handler over a spacer and
  nothing else is at the point
- **THEN** the hit node is the handler and the chain ends with that
  component

### Requirement: Provenance costs only render misses

Provenance SHALL be recorded in every run, with no enabling flag or build
mode, and SHALL add work only when a component body is rendered and when
a recorded node is rebuilt: a render-cache hit and event dispatch SHALL
allocate and write nothing for it. The record SHALL NOT retain the props
map, and a record SHALL be collectable together with its node.

#### Scenario: records exist without opting in

- **WHEN** an app renders its view with no debug option and a subtree was
  cached before anyone asked for provenance
- **THEN** `hitTest` over that subtree reports its component chain

#### Scenario: hits add no records

- **WHEN** an already cached component call is rendered again
- **THEN** no new root copy and no new record are made
