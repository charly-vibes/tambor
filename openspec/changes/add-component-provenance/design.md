# Design: add-component-provenance

## Context

- `render(c)` = `cachedRender(c, () => resolve(body(props)))`. Nested
  calls resolve inside the parent's run; the output is plain nodes and
  groups.
- The render cache is keyed by component identity, label measure and the
  canonical props map (`src/model/component-cache.ts`). Props include
  every `$k`, `$extra` and `$context`. Equal props return the **same
  object**, possibly under different parents. Unserializable props
  (functions, `Map`, …) skip the cache.
- `memo()` and `createSelector` let apps keep rendered subtrees for as
  long as their state slice lives.
- Constructors deep-freeze; groups and `resolve`-rebuilt containers are
  usually unfrozen. A body may return a module constant, a prop value or
  a child's output unchanged.
- There is no build step, `NODE_ENV` or define in the library.

## Data

```ts
interface Provenance {
  readonly component: Component;                   // identity; .name
  readonly callSite: Path;                         // props.$extra
  readonly paths: Readonly<Record<string, Path>>;  // declared k -> $k
}
interface Hit {
  readonly node: Node;                    // topmost node at pos
  readonly pos: Vec2;                     // in that node's frame
  readonly chain: readonly Provenance[];  // outermost first
}
function hitTest(view: Elem, pos: Vec2): Hit | null;
```

`paths` holds the paths exactly as the body received them: a `nil-to-val`
step on defaulted props, and a path into the call-site scratch for a
literal prop passed without a `$k`. `select(state, paths[k])` equals the
prop (`path_resolves`). `callSite` is the address of the call's scratch
state; a caller that passes `extra`/`$extra` explicitly (the dropdown
list) hands the child the caller's address, and the report says so.

## Decisions

- **D1 Side table, not a node field.** `WeakMap<object, readonly
  Provenance[]>`. A string key would change every root's shape
  (deep-equality tests, interop plain data, the corpus' node keys) and
  `deepFreeze` would walk the record. A symbol field avoids none of the
  allocation, is compared by deep equality, cannot sit on a group
  without being lost by array copies, and does not survive constructor
  rebuilds. A wrapper node would add a tag to the closed union, a row to
  the router and every geometry and backend table, and change the tree
  shape for all consumers.
- **D2 Always copy the root.** After `resolve`, a non-null object root
  is shallow-copied (arrays by spread, nodes by object spread, which
  keeps the button's symbol-keyed measure; frozen iff the original was),
  and the copy gets `[own, ...chainOf(original)]`. Only copies (and D3
  targets) are ever in the table, so:
  - a module constant returned by components A and B stays unclaimed;
    each gets its own copy and its own record;
  - a child's output returned unchanged (`() => call(child)`, or a
    rendered node passed as a prop) has the child's chain, and the
    parent prepends itself;
  - a cached child shared by two parents carries only its own chain; the
    parent part comes from the walk, so no parent pointer can be wrong.
  The cache stores the copy, so identity across hits (renderer splices,
  group index, `bounds` memo) holds. A nil or primitive root records
  nothing. Rejected: claim the body's object in place and copy on
  collision — after the fact a shared constant and a pass-through look
  the same.
- **D3 Rebuilds carry.** `setSize` and `makeNode` copy the entry from
  the old node to the new one. An app that spreads a rendered node into
  a new object itself drops that node's record; records on ancestors and
  descendants remain.
- **D4 Record on every miss, no switch.** A switch would leave every
  subtree already held by the render cache, the route-time view cache or
  an app's `memo` without records at the moment someone wants to
  inspect, and `memo` caches cannot be flushed. Build-time stripping
  would need a build contract the library does not have. Recording is
  cheap enough that neither is worth a second mode.
- **D5 Store paths, not props.** The record references the component
  and the path arrays already built by `call`; it does not retain the
  props object, so old state values are not kept alive by a cached node.
  (The call-site key string inside `$extra` is already retained by the
  cache key.)
- **D6 Layers.** `src/provenance.ts` is a bottom-layer module like
  `label.ts`: model writes it, views carries it, events reads it. It
  stores untyped record arrays; `Provenance` is declared in
  `model/component.ts`, where `Path` is importable. The table is a
  documented module-state carve-out: it is keyed by object identity and
  holds facts about immutable render results, like the render cache.
- **D7 The hit test lives beside the router.** `src/events/hit.ts`
  reuses `intoFrame`/`insideClip` and `bounds`, so it maps positions as
  `dispatch` does. Its per-tag table `satisfies Record<Node["type"], …>`
  so a new node type must choose. It is visual, not a dry-run dispatch:
  - children are tried last to first (topmost drawn wins);
  - transforms map the position, `scissor` rejects points outside its
    clip, `keyed` is transparent;
  - leaves that draw, `button` and `checkbox` are hit within their
    half-open bounds; `spacer` draws nothing and is never hit;
  - a `handler` or `wrap` of a pointer kind whose children all miss is
    hit within its own bounds, so an invisible click target (handler over
    a spacer) resolves to its component;
  - a foreign node is traversed through its `drawables`.
  The chain is the concatenation of the table entries of every object on
  the path, root first. No group index: a linear walk per inspection
  click is enough.

## Production cost

| path | added work |
|------|------------|
| render-cache hit | none |
| render-cache miss, or uncacheable render | one shallow root copy, one record with its `paths` object, one chain array, one `WeakMap` get and set |
| `setWidth`/`setHeight`/`makeNode` | one `WeakMap` get, a set when found |
| dispatch, layout reads, painting | none |
| `hitTest` | O(nodes), only when called |

Memory: one entry per live rendered root, collected with the node.
Bundle: the table and the copy are in the render path; `hitTest` is
tree-shaken unless imported.

Budget, to be measured at implementation: at most 10% on a render-miss
micro-benchmark of a small component (the miss is dominated by the
canonical props key, about 5 µs), and no allocation on a hit.

## Risks / Trade-offs

- An uncacheable component that returns a constant node now gets a new
  root identity on each derive, so a backend rebuilds that one node
  instead of splicing it; its children keep identity. Accepted over a
  second cache for copies.
- A component body that mutates its returned node after rendering no
  longer affects the tree (see proposal Impact). Component renders are
  required to be pure (`render_pure`), and the `keyed` pattern mutates
  the inner node, which is not copied.
- Two calls with equal props at two places are one cached subtree with
  one record: they are the same call site by `call_site_identity` and
  cannot be told apart by provenance, only by the hit position.

## Migration

None for consumers: no node shape, effect or event changes. Rollback is
reverting the change.
