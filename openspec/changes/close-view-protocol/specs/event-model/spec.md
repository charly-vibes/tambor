## MODIFIED Requirements

### Requirement: coords_translated

Position-bearing events SHALL be routed in the local frame of every
transform wrapper they descend through: `translate` subtracts its
origin (unchanged), `scale` inverse-maps the position through its
factors, and `rotate` inverse-rotates the position about the wrapper
origin — so a node's handlers receive positions in the node's own
coordinate frame regardless of the transform stack above it.

#### Scenario: scaled frame receives local position

- **WHEN** a pointer event lands inside a button placed under
  `scale(2, 2, button)`
- **THEN** the button's handler fires with the position inverse-mapped
  into the button's own frame, and a press outside the scaled frame
  does not fire it

#### Scenario: rotated frame receives local position

- **WHEN** a pointer event lands inside a node under `rotate(90°, n)`
- **THEN** the handler fires with the position inverse-rotated into
  the node's frame

## ADDED Requirements

### Requirement: Keyed wrappers are transparent to events

The event router SHALL route through a `keyed` wrapper exactly as
through its inner node — a handler under `keyed(k, n)` SHALL fire with
the same intents as the same handler on `n` unkeyed — and the key
SHALL carry no event semantics (keys exist for the renderer's
reconciliation).

#### Scenario: handler under keyed fires

- **WHEN** a pointer event hits a button wrapped in `keyed(1, b)` at
  the same position that fires `b` bare
- **THEN** the wrapped button returns the same intent list as the bare
  one

### Requirement: Scissor clips pointer events to the rect

A `scissor` wrapper SHALL drop pointer events (mouse-down, mouse-up,
mouse-move, scroll, drop) whose position falls outside its rectangle
after local-frame mapping, and SHALL pass keyboard, clipboard and
global events through unchanged — scissor is a draw clip with a
matching input clip, never an input gate for the events delivered to
every descendant.

#### Scenario: press outside the clip is inert

- **WHEN** a pointer event lands outside the scissor rectangle over a
  button inside the clip
- **THEN** the button returns no intents

#### Scenario: keyboard passes the clip

- **WHEN** a key event descends through a scissor wrapper
- **THEN** the wrapper forwards it unchanged to its children

### Requirement: The router table is exhaustive

The event router SHALL type-check its wire table against the closed
Node union (`satisfies Record<WrapperTag, Wire>`) and its leaf set
against the union's leaf tags, so a new node type without a wire or a
leaf declaration fails to compile; a tag that reaches the router
outside the union SHALL throw under the strict profile (naming the
tag) and be logged-and-skipped under the membrane profile.

#### Scenario: missing wire fails to compile

- **WHEN** a wrapper node type is added to the union without adding a
  wire
- **THEN** the router module fails to compile on the `satisfies`
  check

#### Scenario: unknown host tag throws under strict

- **WHEN** a view object with an unrecognized `type` reaches the
  router under the strict profile
- **THEN** the router throws naming the tag (membrane profile: logged
  and skipped)
