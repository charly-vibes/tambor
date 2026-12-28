# Add component provenance

## Why

Rendering replaces a component call with the plain nodes its body
returned (`resolve`, `src/model/component.ts`), so a node under the
pointer cannot be traced to the component that produced it, the call
site, or the state paths it was given: a rendered label carries `type`,
`text` and `measure`, nothing else. An inspector, a "which component is
this" tool, or an agent proposing a change to a clicked element has no
way back to the code or the state.

## What Changes

- **Provenance record** per rendered component: `component` (the
  `Component` object; `name` for display), `callSite` (the call's
  `$extra` path, whose last step is the call-site key of
  `call_site_identity`) and `paths` (every declared prop `k` → its
  `$k`). Every field is a function of the component and its props, which
  is what the render cache is keyed on, so a cache hit can never report
  another call's provenance.
- **Side table, not a node field.** A `WeakMap` from a rendered root
  object to its chain of records. Nodes gain no key: deep equality,
  interop plain data, the router, geometry and the backends are
  untouched.
- **A rendered root is its own object.** `render` returns a shallow copy
  of the root the body resolved to (frozen if the original was), so a
  constant or passed-through node returned by two components is never
  attributed to the wrong one. A component whose whole output is another
  component yields both records, outer first.
- `setWidth`, `setHeight` and `makeNode` carry provenance to the node
  they rebuild (the layout helpers rebuild through them).
- **`hitTest(view, pos)`** returns the topmost node at a view position,
  the position in that node's frame and the chain of provenance records
  from the outermost component to the innermost, or `null`. It is
  geometric: no handler is called and no intent is produced.
- **Production cost**: always recorded, no flag and no build mode. Work
  happens only on a render-cache miss (one shallow copy, one record, one
  `WeakMap` write); cache hits, frames and event dispatch pay nothing.

## Non-goals

- No source file or line. tambor has no build step or macro to supply
  them; `callSite` is the runtime call-site identity. A tool that needs
  files maps the `Component` object or name to them itself.
- No provenance for views built without `render`/`call` (plain view
  functions, `memo` alone, the typed and interop `defui` sugar).
- No inspector UI, overlay, click-to-inspect wiring or DOM attribute
  (`add-gallery-inspector` and `add-runtime-inspector` are the possible
  consumers).
- No authorship tracking: the chain says which components' output
  contains a node, not which one constructed it.
- No `ViewPatch` or preview workflow.

## Impact

- Affected specs: `component-provenance` (new capability, ADDED only).
- Affected code: new `src/provenance.ts` (the table) and
  `src/events/hit.ts` (the hit test); `src/model/component.ts`
  (`render`, the `Provenance` type); `src/views/geometry.ts`
  (`setSize`, `makeNode`); `src/core.ts` (exports); the dependency
  layers, module-state carve-out list, surface snapshot and pack
  allowlist.
- Behavior change: `render` no longer returns the very object a
  component body returned. A body that returns an object it later
  mutates no longer changes the rendered tree through that reference;
  the object's children keep their identity.
- Depends on the landed `close-view-protocol` (closed `Node` union,
  `events/frames.ts`). No dependency on unlanded changes;
  `add-styled-view-nodes`' rounded clip and pivoted rotate are picked up
  through the shared frame functions.
