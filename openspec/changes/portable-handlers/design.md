# Design: portable handlers

## Decisions

- **D1 One concept.** A function hides in several unrelated places; one
  form covers all of them. Rejected: a separate notation per place.
- **D2 A name plus data, not a small language.** Component logic such as
  the textarea's key map stays ordinary TypeScript, registered once.
  Rejected: event placeholders (`{ $event: "pos" }`) with conditions, which
  grow into a second programming language; and serialized source, which
  is unsafe and breaks when code is minified. Placeholders may return
  later as sugar for authors who cannot register a ref, such as agents.
- **D3 Refs resolve while routing, not while applying.** Returning no
  intents makes a pointer event fall through to the element below
  (`pointer_first_match`). Turning handlers into effects would lose that,
  since an effect cannot decline an event.
- **D4 The ref holds what the closure held.** Values are captured at
  render, as `args_captured_at_render` requires. No handler starts
  reading current state.
- **D5 The host lends what is not data.** A ref receives `env`:
  - `inner()`, the wrapped body's own answer. Hover, wheel and Enter
    middleware need it; today hover captures its body and re-dispatches.
  - `measure`, for hit-testing text. `Metrics` holds a function, so the
    textarea's extended profile is not portable until this lands. The
    prototype covered only the default profile.
  - `now()`. `Date.now()` in the textarea makes replays differ.
- **D6 Names belong to the app.** `makeApp({ refs: { ...sliderRefs,
  ...selectRefs } })`, like effect maps. Names read `component/action`.
  A duplicate name throws at `makeApp`, an unknown one when its event
  arrives, naming the ref. The prototype used one global map; that must
  not ship.
- **D7 A list is a constant handler.** Most component handlers ignore
  the event. An empty list declines it.
- **D8 Portability is checked, not assumed.** The check walks the view
  and reports paths such as `/0/drawables/1/handler`. It runs per derived
  view, so it is off by default and meant for tests and for apps that
  send their views.
- **D9 A received view is untrusted.** It can only name refs, never bring
  code. `fromJson` takes an `allow` list, and a ref may declare
  `check(data)` to validate its data. Effects need the same allow list,
  or a received view could delete any path.

- **D10 Shipped components are portable; app code may choose.** No
  component in `src/components` may put a closure of its own in a view. A
  closure the caller passed in is the caller's choice. Rejected: banning
  closures everywhere, which costs every app and helps only those that
  move views.
- **D11 A canvas layer travels as a description.** Its node holds pixels,
  which JSON turns into a plain object, so `closures()` misses it. A
  portable layer is created with a name and draws data found by id:
  `{ type: "canvas-layer", draw, width, height, data }`, where `draw` is
  the registered name and `data` is a JSON id. The host looks the data up
  and rasterizes, keeping its cache keyed on the data's identity as now.
  Layers without a name keep working and are reported as not portable.
  Rejected: sending the pixels, which are large and fixed to one scale.
- **D12 Handlers point to items by id.** A stored view may be older than
  the state it changes. After the first of three todos was removed, a
  delete of "position 1" removed the wrong one. The existing `by-key`
  step removed the right one, and threw when it was gone. A filter plus a
  position is no substitute: setting a field on a missing item inserted a
  new, broken item. Component calls over a list therefore build
  `["by-key", field, value]` when rows have an id.
- **D13 A stale intent is refused, not guessed.** `keyed-not-found` from
  a received view is reported to the host and the batch has no effect.
  Today the effects before the throw stay applied, so this needs
  `make-effects-transactional`.

- **D14 Events that share data share a node.** `onShared(data, refs)`
  answers several input events with refs over one `with`, written once;
  it behaves as `on` for each event. The textarea uses it: the todo view
  is 7.9 kB of JSON against 15.4 kB with one `with` per event.

## Costs seen in the prototype

- **Size.** The todo view reached 37 kB as JSON. Each textarea carries
  its text and editing state five times, once per handler. The shared node
  of D14 is the first step. Only if that is not enough, let a ref name a state path instead of a value.
- **Indirection.** Reading `slide({ $num, min, max })` means a jump to
  `slide`. The type of `with` keeps that jump checked.

## Risks

- A renamed ref breaks stored views. Names are therefore public API for
  apps that store views; a map entry may list old names.
- `with` may capture something that is not data, such as a `Date`. The
  portability check reports anything JSON would change, not only
  functions.

## Expected, not measured

- Component calls whose props hold a function skip the render cache
  today. Refs should make them cacheable.
- Focus on a row of a filtered list becomes comparable, because equal
  refs are structurally equal. Path equality must then compare plain
  objects.

## Open questions

1. Should components keep accepting closures from callers (`onClick`,
   `onMouseOut`)? Proposed: yes, and the view is then not portable.
2. Should `portable` become the default for the strict profile later?
   Proposed: decide after the examples run with it for a while.
