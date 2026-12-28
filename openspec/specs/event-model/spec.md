---
id: event.model
kind: intent
statement: "WHEN an input event arrives at a node THE event router SHALL hit-test it against the node bounds and return the intents produced by the matching descendants under the delivery rule of that event type."
---

# event.model

## Purpose

Port of the default protocol implementations in `membrane.ui` (the `Object` extension near the top of `ui.cljc`) and of the `OnMouseDown`, `OnMouseUp`, `OnKeyPress` and related records. The delivery rule differs per event type, and the first draft of this corpus got it wrong. **Pointer events (mouse-event, mouse-move, scroll, drop) are first-match-wins:** children are tried last to first, meaning topmost first, and the first non-empty intent list stops the search. **Key-press, key-event, clipboard and mouse-enter-global events concatenate** the intents of all children in order. **mouse-move-global is delivered to every descendant** with the offset adjusted by each origin. Hit-testing is half-open: 0 at or below local x below width, and the same on y. Everything is a pure function, `dispatch(view, event)` returns a list of intents.

## Constraints

| id | kind | expr | traces_to |
|----|------|------|-----------|
| hit_half_open | invariant | a node accepts a pointer position only when 0 <= x - originX < width and 0 <= y - originY < height, so the right and bottom edges are exclusive | [[event.model]] |
| local_pos_passed | invariant | a pointer handler receives the position relative to its own node origin | [[event.model]] |
| coords_translated | invariant | descending through a transform wrapper maps the event position into the child frame: Translate(x, y) subtracts x and y, Scale(sx, sy) divides by the factors and Rotate(theta) rotates back by theta about the wrapper origin | [[event.model]] |
| keyed_transparent | invariant | a keyed wrapper delivers every event as its inner node does and the key carries no event semantics | [[event.model]] |
| scissor_clips_pointer | invariant | a scissor wrapper yields nothing for a mouse-down, mouse-up, mouse-move, scroll or drop outside its half-open rect and forwards key, clipboard and global events unchanged | [[event.model]] |
| router_exhaustive | invariant | the wire table and the leaf set type-check against the closed node union, and a tag outside the union throws under strict naming the tag and is logged and skipped under membrane | [[event.model]] |
| pointer_first_match | invariant | for mouse-event, mouse-move, scroll and drop the children are tried in reverse order and the first non-empty intent list wins, and later children are not consulted | [[event.model]] |
| down_handler_terminal | invariant | an on-mouse-down node calls its handler on a mouse-down inside bounds and does not descend into its children for that event | [[event.model]] |
| up_handler_descends | invariant | an on-mouse-down node forwards a mouse-up to its children in reverse order, and symmetrically an on-mouse-up node forwards a mouse-down | [[event.model]] |
| outside_bounds_nil | invariant | a pointer event outside the bounds of a node yields no intents from that node | [[event.model]] |
| key_concat | invariant | key-press, key-event and clipboard events visit every child in order and concatenate the results | [[event.model]] |
| global_move_all | invariant | mouse-move-global visits every descendant, passing the position minus each origin, and concatenates the results | [[event.model]] |
| bubble_after_children | invariant | after the child results are collected the node applies its bubble function once, and the default is identity | [[event.model]] |
| capability_queries | invariant | has-key-press, has-key-event and has-mouse-move-global are true when the node or any descendant handles that event, so a backend can skip delivery | [[event.model]] |
| button_fires_on_down | invariant | a ui button returns its on-click result on a mouse-down inside its bounds and nothing on mouse-up | [[event.model]] |
| event_pure | invariant | dispatching an event never mutates the view tree or state | [[event.model]] |
| pointer_unified | invariant | mouse, touch and pen input normalise to one pointer shape with position, button, down flag, modifiers and pointerType | [[event.model]] |
| tap_vs_drag | invariant | a pointer-up within 10 px and 300 ms of its pointer-down is a tap, which emits mouse-down then mouse-up, and anything else is a drag | [[event.model]] |
| pointer_group_index | invariant | for a group with at least 64 children a pointer delivery consults a bounds index over the children — cached on the group's identity — and tries the containing candidates in original-position order until one responds, byte-identically to the reverse linear walk; groups below the threshold and groups whose subtree contains a bubble, wrap, scale or rotate node or a tag outside the node union keep the reverse linear walk | [[event.model]] |

## Model

### States

- `idle`
- `pressed`
- `dragging`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_press | idle | pressed | [[event.model.hit_half_open]] |
| t_drag | pressed | dragging | [[event.model.tap_vs_drag]] |
| t_tap | pressed | idle | [[event.model.tap_vs_drag]] |
| t_release | dragging | idle | [[event.model.event_pure]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_half_open | unit | [[event.model.hit_half_open]] | spacer(20, 20) probed at 0, 19, 20 and -1 | positions 0 and 19 hit and 20 and -1 miss |
| p_local | unit | [[event.model.local_pos_passed]] | handler at translate(10, 10) probed at [15, 15] | handler sees [5, 5] and README returns the intent [:say-hello] |
| p_coords | unit | [[event.model.coords_translated]] | nested translates | handler sees the point minus the sum of offsets |
| p_first_match | unit | [[event.model.pointer_first_match]] | two overlapping nodes both with handlers | only the later sibling's intents are returned |
| p_down_terminal | unit | [[event.model.down_handler_terminal]] | on-mouse-down wrapping a node that also handles down | only the outer handler fires |
| p_up_descends | unit | [[event.model.up_handler_descends]] | on-mouse-down wrapping a node that handles up | the inner up handler fires |
| p_outside | unit | [[event.model.outside_bounds_nil]] | points outside all nodes | result is empty |
| p_key_concat | unit | [[event.model.key_concat]] | three siblings that each handle key-press | the output is the three results in order |
| p_global_move | unit | [[event.model.global_move_all]] | handlers at several offsets | each receives its own local position and all fire |
| p_bubble | unit | [[event.model.bubble_after_children]] | node with a counting bubble | bubble runs exactly once per event |
| p_capability | unit | [[event.model.capability_queries]] | trees with and without key handlers | the query matches whether any descendant handles the event |
| p_button | unit | [[event.model.button_fires_on_down]] | down and up inside and outside | only a down inside returns on-click |
| p_event_pure | unit | [[event.model.event_pure]] | random events | tree and state unchanged afterwards |
| p_pointer | unit | [[event.model.pointer_unified]] | mouse, touch and pen inputs | all produce the same normalised shape |
| p_tap | unit | [[event.model.tap_vs_drag]] | random down-up pairs | classification matches the slop and time thresholds |
| p_pointer_index_equiv | unit | [[event.model.pointer_group_index]] | groups of 80 generated interactive children (handlers, buttons, plain leaves, nested translates) probed by pointer events at generated positions | the indexed delivery equals the naive child loop — first non-empty intent list scanning from the end — on every probe |
| p_pointer_index_bubble | unit | [[event.model.pointer_group_index]] | a large group carrying a bubble and a wrap whose synthesized intents require no bounds containment | the synthesized intents are still delivered and the topmost hit child still wins |
| p_keyed_transparent | unit | [[event.model.keyed_transparent]] | buttons bare and under one or nested keyed wrappers, hit and missed | each wrapped delivery returns the intent list of the bare node |
| p_inverse_map | unit | [[event.model.coords_translated]] | handlers under scale and under a 90 degree rotate, alone and in a group of 70, probed inside and outside the transformed frame | a handler sees the position in its own frame, does not fire outside it, and the group delivers as the wrapper alone does |
| p_scissor_clip | unit | [[event.model.scissor_clips_pointer]] | pointer, key and global events probed inside, on the edge of and outside a scissor rect | pointer events outside the half-open rect yield nothing and the others are delivered |
| p_router_unknown | unit | [[event.model.router_exhaustive]] | a tag outside the union under each profile, bare, gated and among siblings | strict throws naming the tag and membrane logs it, skips it and delivers the siblings |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated scenario;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_pointer_index_equiv

- **WHEN** groups of 80 generated interactive children (handlers, buttons, plain leaves, nested translates) probed by pointer events at generated positions
- **THEN** the indexed delivery equals the naive child loop — first non-empty intent list scanning from the end — on every probe
- **VERIFIES** [[event.model.p_pointer_index_equiv]]

#### Scenario: p_pointer_index_bubble

- **WHEN** a large group carrying a bubble and a wrap whose synthesized intents require no bounds containment
- **THEN** the synthesized intents are still delivered and the topmost hit child still wins
- **VERIFIES** [[event.model.p_pointer_index_bubble]]

#### Scenario: p_half_open

- **WHEN** spacer(20, 20) probed at 0, 19, 20 and -1
- **THEN** positions 0 and 19 hit and 20 and -1 miss
- **VERIFIES** [[event.model.p_half_open]]

#### Scenario: p_local

- **WHEN** handler at translate(10, 10) probed at [15, 15]
- **THEN** handler sees [5, 5] and README returns the intent [:say-hello]
- **VERIFIES** [[event.model.p_local]]

#### Scenario: p_coords

- **WHEN** nested translates
- **THEN** handler sees the point minus the sum of offsets
- **VERIFIES** [[event.model.p_coords]]

#### Scenario: p_first_match

- **WHEN** two overlapping nodes both with handlers
- **THEN** only the later sibling's intents are returned
- **VERIFIES** [[event.model.p_first_match]]

#### Scenario: p_down_terminal

- **WHEN** on-mouse-down wrapping a node that also handles down
- **THEN** only the outer handler fires
- **VERIFIES** [[event.model.p_down_terminal]]

#### Scenario: p_up_descends

- **WHEN** on-mouse-down wrapping a node that handles up
- **THEN** the inner up handler fires
- **VERIFIES** [[event.model.p_up_descends]]

#### Scenario: p_outside

- **WHEN** points outside all nodes
- **THEN** result is empty
- **VERIFIES** [[event.model.p_outside]]

#### Scenario: p_key_concat

- **WHEN** three siblings that each handle key-press
- **THEN** the output is the three results in order
- **VERIFIES** [[event.model.p_key_concat]]

#### Scenario: p_global_move

- **WHEN** handlers at several offsets
- **THEN** each receives its own local position and all fire
- **VERIFIES** [[event.model.p_global_move]]

#### Scenario: p_bubble

- **WHEN** node with a counting bubble
- **THEN** bubble runs exactly once per event
- **VERIFIES** [[event.model.p_bubble]]

#### Scenario: p_capability

- **WHEN** trees with and without key handlers
- **THEN** the query matches whether any descendant handles the event
- **VERIFIES** [[event.model.p_capability]]

#### Scenario: p_button

- **WHEN** down and up inside and outside
- **THEN** only a down inside returns on-click
- **VERIFIES** [[event.model.p_button]]

#### Scenario: p_event_pure

- **WHEN** random events
- **THEN** tree and state unchanged afterwards
- **VERIFIES** [[event.model.p_event_pure]]

#### Scenario: p_pointer

- **WHEN** mouse, touch and pen inputs
- **THEN** all produce the same normalised shape
- **VERIFIES** [[event.model.p_pointer]]

#### Scenario: p_tap

- **WHEN** random down-up pairs
- **THEN** classification matches the slop and time thresholds
- **VERIFIES** [[event.model.p_tap]]

#### Scenario: p_keyed_transparent

- **WHEN** buttons bare and under one or nested keyed wrappers, hit and missed
- **THEN** each wrapped delivery returns the intent list of the bare node
- **VERIFIES** [[event.model.p_keyed_transparent]]

#### Scenario: p_inverse_map

- **WHEN** handlers under scale and under a 90 degree rotate, alone and in a group of 70, probed inside and outside the transformed frame
- **THEN** a handler sees the position in its own frame, does not fire outside it, and the group delivers as the wrapper alone does
- **VERIFIES** [[event.model.p_inverse_map]]

#### Scenario: p_scissor_clip

- **WHEN** pointer, key and global events probed inside, on the edge of and outside a scissor rect
- **THEN** pointer events outside the half-open rect yield nothing and the others are delivered
- **VERIFIES** [[event.model.p_scissor_clip]]

#### Scenario: p_router_unknown

- **WHEN** a tag outside the union under each profile, bare, gated and among siblings
- **THEN** strict throws naming the tag and membrane logs it, skips it and delivers the siblings
- **VERIFIES** [[event.model.p_router_unknown]]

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

The library SHALL report, with its path, every place where a view holds
a value that JSON would not preserve, except label measures, which the
host lends. A view with no such place SHALL behave identically after a
JSON round trip. When the reader gives an allow list, it SHALL limit the ref
and effect names a received view itself carries, including the effect
lists the view supplies; what an allowed ref emits, and at which paths,
is that ref's behaviour, guarded only by its data check, which a ref MAY
declare. Reading SHALL refuse a node whose type is not a string and an
image or canvas layer larger than the reader allows.

#### Scenario: every value JSON would change is named

- **WHEN** a view holds a closure, a non-finite number, a class instance,
  a symbol, a cycle or undefined outside a node position
- **THEN** the check reports the path of each, and no label measure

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

#### Scenario: a ref checks the data it receives

- **WHEN** a view is read whose ref declares a data check and carries
  data the check refuses
- **THEN** reading fails and names the ref

#### Scenario: a received node is named by a string

- **WHEN** a view is read holding a node whose type is not a string
- **THEN** reading fails

#### Scenario: a received effect list is admitted wherever it sits

- **WHEN** a view is read with an allow list and a start-scroll holds a list
  naming an effect outside it
- **THEN** reading fails and names the effect

#### Scenario: an empty handlers map forwards

- **WHEN** an event is routed to a shared node that names no handler
- **THEN** the node's drawables receive it

#### Scenario: a type naming a prototype key is unknown

- **WHEN** a node's type is a key every object inherits, such as constructor
- **THEN** it is treated as any other unknown node type

#### Scenario: a received image is bounded

- **WHEN** a view is read holding an image or canvas layer whose size is
  negative, not finite or above the reader's maxPixels
- **THEN** reading fails and names the node

### Requirement: Shipped components are portable

A component shipped with the library SHALL NOT place in its view a value
that JSON would not preserve, except label measures and values its caller
passed in.

#### Scenario: portable input gives a portable view

- **WHEN** any shipped component is rendered with props that JSON
  preserves
- **THEN** the portability check reports nothing
