---
id: app.keyed.dom.reconciliation
kind: intent
statement: "WHEN a frame's children carry declared keys THE DOM backend SHALL splice the previous frame's subtrees across positions by key while drawn output, geometry and accessibility stay exactly the unkeyed shape."
---

# app.keyed.dom.reconciliation

## Purpose

Keyed DOM reconciliation (ticket tambor-tvgi, change
add-keyed-dom-reconciliation): positional identity reuse
(app.runtime.invalidation) loses every row on an insert or remove at the
front of a list. A `keyed(key, drawable)` helper lets apps declare a key
per row — plain frozen data the renderer reads, never part of the drawn
output — and the DOM backend splices the previous frame's subtree across
positions when the key matches and the Elem is identity-equal. Matching
is conservative: it fires only inside app.runtime.invalidation's reuse
gate, only within the same parent container, and duplicate keys degrade
to the positional rules. Paths get the state-side counterpart
`["by-key", field, value]` (state-paths) and selectors memoize on the
picked slice (components-memo).

## Constraints

| id | kind | expr | traces_to | observes |
|----|------|------|-----------|----------|
| keyed_splice_matching | invariant | the DOM backend splices the previous frame's DOM subtree for a child whose declared key matches a previous child of the same container (Object.is) and whose Elem is identity-equal to it, regardless of position, donating each range at most once per frame; unkeyed children follow app.runtime.invalidation's positional rule, no keyed match builds fresh, and a keyed child whose Elem differs from its key match rebuilds — drawn output never depends on keys | [[app.keyed.dom.reconciliation]] |  |
| keyed_boundaries | invariant | keyed matching fires only inside app.runtime.invalidation's reuse gate (a hinted frame with a known ChangeSet) and only within a rebuild — keys never enable the whole-view short-circuit and never rescue an unknown ChangeSet; a key matches only within the same parent container, and duplicate keys degrade: the first match donates and further same-key children follow the positional/fresh rules | [[app.keyed.dom.reconciliation]] |  |
| keys_plain_data | invariant | keyed(key, drawable) attaches a declared key — a non-empty string or a finite number — to a drawable as plain frozen data the renderer reads, rejects a non-primitive key, an empty string, a non-finite number or a group drawable loudly with a TypeError at construction, never changes the drawable's drawn output, and leaves children without keys on the positional rule unchanged | [[app.keyed.dom.reconciliation]] |  |
| keyed_wrapper_transparent | invariant | a keyed wrapper is a first-class Elem every view-model query reads through to its inner drawable — origin, bounds, children, makeNode rebuild and the accessibility mirror all resolve to the inner node — so drawn output and geometry never depend on the key, and nesting keyed inside keyed is a loud TypeError at construction | [[app.keyed.dom.reconciliation]] |  |

## Model

### States

- `planning`
- `splicing`
- `rebuilt`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_plan | planning | splicing | [[app.keyed.dom.reconciliation.keyed_splice_matching]] |
| t_rebuild | splicing | rebuilt | [[app.keyed.dom.reconciliation.keyed_boundaries]] |
| t_next_plan | rebuilt | planning | [[app.keyed.dom.reconciliation.keys_plain_data]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_keyed_splice | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | children a, b, c keyed k1, k2, k3 rebuilt as c, a, b with unchanged Elems | all three rows splice their previous elements — the same element references reappear in the new order and no row rebuilds |
| p_keyed_insert | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | a keyed row inserted mid-list into a memo-stable history | only the inserted row builds fresh and every subsequent keyed row keeps its previous element references |
| p_keyed_remove | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | a keyed row removed from a keyed list | the remaining keyed rows keep their previous element references and the removed row's record is dropped |
| p_key_extractor | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | reconcile over an explicit key extractor | the plan splices by the extracted keys exactly as by declared keys |
| p_null_inner_safe | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | a keyed row whose inner drawable is null across keyed frames | the row draws nothing and never throws |
| p_stable_key_content_rebuilds | unit | [[app.keyed.dom.reconciliation.keyed_splice_matching]] | a child whose declared key matches the previous frame but whose Elem is a fresh object | that child rebuilds — the previous DOM is never spliced |
| p_keyed_unknown_rebuild | unit | [[app.keyed.dom.reconciliation.keyed_boundaries]] | a frame whose ChangeSet is unknown with keyed children | no subtree is spliced for the frame — the full conservative rebuild happens |
| p_hintless_never_reuses | unit | [[app.keyed.dom.reconciliation.keyed_boundaries]] | a draw without a reuse hint, with keys present | nothing reuses — keys never replace the hint |
| p_keys_never_short_circuit | unit | [[app.keyed.dom.reconciliation.keyed_boundaries]] | an identity-equal known frame then an identity-equal unknown frame, children keyed | the known frame skips exactly as pinned and the unknown frame still rebuilds regardless of keys |
| p_key_per_container | unit | [[app.keyed.dom.reconciliation.keyed_boundaries]] | a child whose key matched under a different parent container in the previous frame | the child rebuilds — keyed matching is per-container |
| p_duplicate_keys_degrade | unit | [[app.keyed.dom.reconciliation.keyed_boundaries]] | two children of one container declaring the same key | the first splices its key match and the second follows the positional/fresh rules without throwing |
| p_unkeyed_positional | unit | [[app.keyed.dom.reconciliation.keys_plain_data]] | a frame whose children carry no declared keys | reuse behaves exactly as app.runtime.invalidation pins — same-position identity splice, conservative rebuild otherwise |
| p_invalid_keys_rejected | unit | [[app.keyed.dom.reconciliation.keys_plain_data]] | keyed called with an object key, null, an empty string, NaN or a group drawable | construction throws a TypeError and nothing is built |
| p_wrapper_transparent | unit | [[app.keyed.dom.reconciliation.keyed_wrapper_transparent]] | a translate row with real extent wrapped as keyed | the wrapper's origin, bounds, width and height equal the inner node's and its children are exactly the inner drawable |
| p_wrapper_roundtrip | unit | [[app.keyed.dom.reconciliation.keyed_wrapper_transparent]] | makeNode over a keyed row | the wrapper roundtrips through the keyed constructor |
| p_keyed_group_member | unit | [[app.keyed.dom.reconciliation.keyed_wrapper_transparent]] | a keyed row in a group among unkeyed nodes | isElem accepts the tree and the group's bounds equal the unkeyed tree's bounds |
| p_nested_keyed_rejected | unit | [[app.keyed.dom.reconciliation.keyed_wrapper_transparent]] | keyed called with an already-keyed drawable | construction throws a TypeError |
| p_a11y_walkthrough | unit | [[app.keyed.dom.reconciliation.keyed_wrapper_transparent]] | a keyed row wrapping a button | the accessibility tree exposes the button exactly as the unkeyed tree does |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated test;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_keyed_splice

- **WHEN** children keyed k1, k2, k3 are rebuilt reordered with unchanged Elems
- **THEN** all three rows splice their previous elements — the same references reappear in the new order and no row rebuilds
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keyed_splice]]

#### Scenario: p_keyed_insert

- **WHEN** a keyed row is inserted mid-list into a memo-stable history
- **THEN** only the inserted row builds fresh and every subsequent keyed row keeps its previous element references
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keyed_insert]]

#### Scenario: p_keyed_remove

- **WHEN** a keyed row is removed from a keyed list
- **THEN** the remaining keyed rows keep their previous element references and the removed row's record is dropped
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keyed_remove]]

#### Scenario: p_key_extractor

- **WHEN** reconcile runs over an explicit key extractor
- **THEN** the plan splices by the extracted keys exactly as by declared keys
- **VERIFIES** [[app.keyed.dom.reconciliation.p_key_extractor]]

#### Scenario: p_null_inner_safe

- **WHEN** a keyed row's inner drawable is null across keyed frames
- **THEN** the row draws nothing and never throws
- **VERIFIES** [[app.keyed.dom.reconciliation.p_null_inner_safe]]

#### Scenario: p_stable_key_content_rebuilds

- **WHEN** a child's declared key matches the previous frame but its Elem is a fresh object
- **THEN** that child rebuilds — the previous DOM is never spliced
- **VERIFIES** [[app.keyed.dom.reconciliation.p_stable_key_content_rebuilds]]

#### Scenario: p_keyed_unknown_rebuild

- **WHEN** a frame's ChangeSet is unknown with keyed children
- **THEN** no subtree is spliced for the frame — the full conservative rebuild happens
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keyed_unknown_rebuild]]

#### Scenario: p_hintless_never_reuses

- **WHEN** a draw runs without a reuse hint, with keys present
- **THEN** nothing reuses — keys never replace the hint
- **VERIFIES** [[app.keyed.dom.reconciliation.p_hintless_never_reuses]]

#### Scenario: p_keys_never_short_circuit

- **WHEN** an identity-equal known frame is followed by an identity-equal unknown frame, children keyed
- **THEN** the known frame skips exactly as pinned and the unknown frame still rebuilds regardless of keys
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keys_never_short_circuit]]

#### Scenario: p_key_per_container

- **WHEN** a child's key matched under a different parent container in the previous frame
- **THEN** the child rebuilds — keyed matching is per-container
- **VERIFIES** [[app.keyed.dom.reconciliation.p_key_per_container]]

#### Scenario: p_duplicate_keys_degrade

- **WHEN** two children of one container declare the same key
- **THEN** the first splices its key match and the second follows the positional/fresh rules without throwing
- **VERIFIES** [[app.keyed.dom.reconciliation.p_duplicate_keys_degrade]]

#### Scenario: p_unkeyed_positional

- **WHEN** a frame's children carry no declared keys
- **THEN** reuse behaves exactly as app.runtime.invalidation pins — same-position identity splice, conservative rebuild otherwise
- **VERIFIES** [[app.keyed.dom.reconciliation.p_unkeyed_positional]]

#### Scenario: p_invalid_keys_rejected

- **WHEN** keyed is called with an object key, null, an empty string, NaN or a group drawable
- **THEN** construction throws a TypeError and nothing is built
- **VERIFIES** [[app.keyed.dom.reconciliation.p_invalid_keys_rejected]]

#### Scenario: p_wrapper_transparent

- **WHEN** a translate row with real extent is wrapped as keyed
- **THEN** the wrapper's origin, bounds, width and height equal the inner node's and its children are exactly the inner drawable
- **VERIFIES** [[app.keyed.dom.reconciliation.p_wrapper_transparent]]

#### Scenario: p_wrapper_roundtrip

- **WHEN** makeNode runs over a keyed row
- **THEN** the wrapper roundtrips through the keyed constructor
- **VERIFIES** [[app.keyed.dom.reconciliation.p_wrapper_roundtrip]]

#### Scenario: p_keyed_group_member

- **WHEN** a keyed row sits in a group among unkeyed nodes
- **THEN** isElem accepts the tree and the group's bounds equal the unkeyed tree's bounds
- **VERIFIES** [[app.keyed.dom.reconciliation.p_keyed_group_member]]

#### Scenario: p_nested_keyed_rejected

- **WHEN** keyed is called with an already-keyed drawable
- **THEN** construction throws a TypeError
- **VERIFIES** [[app.keyed.dom.reconciliation.p_nested_keyed_rejected]]

#### Scenario: p_a11y_walkthrough

- **WHEN** a keyed row wraps a button
- **THEN** the accessibility tree exposes the button exactly as the unkeyed tree does
- **VERIFIES** [[app.keyed.dom.reconciliation.p_a11y_walkthrough]]

### Requirement: Keyed sibling matching splices across positions

The DOM backend SHALL splice the previous frame's DOM subtree for a
child whose declared key matches a previous child of the same container
(Object.is) and whose Elem is identity-equal to it, regardless of
position, donating each range at most once per frame. Unkeyed children
follow the positional rule of app-runtime-invalidation; no keyed match
builds fresh; a keyed child whose Elem differs from its key match
rebuilds — drawn output never depends on keys.

#### Scenario: keyed reorder splices

- **WHEN** children `[a, b, c]` keyed k1, k2, k3 are rebuilt as
  `[c, a, b]` with unchanged Elems
- **THEN** all three rows splice their previous elements — the same
  element references appear in the new order and no row rebuilds

#### Scenario: keyed insert splices subsequent rows

- **WHEN** a keyed row is inserted mid-list into a memo-stable history
- **THEN** only the inserted row builds fresh and every subsequent
  keyed row keeps its previous element references — positions shifted,
  DOM not rebuilt

#### Scenario: keyed remove splices the remainder

- **WHEN** a keyed row is removed from a keyed list
- **THEN** the remaining keyed rows keep their previous element
  references and the removed row's record is dropped

#### Scenario: content change under a stable key rebuilds

- **WHEN** a child's declared key matches the previous frame but its
  Elem is a fresh object (the row's content changed)
- **THEN** that child rebuilds — the previous DOM is never spliced

### Requirement: Keyed matching is conservative at the boundaries

Keyed matching SHALL fire only inside app-runtime-invalidation's reuse
gate (a hinted frame with a known ChangeSet) and only within a rebuild:
keys never enable the whole-view short-circuit and SHALL NOT rescue an
unknown ChangeSet. A key SHALL match only within the same parent
container, and duplicate keys SHALL degrade: the first match donates,
further same-key children follow the positional/fresh rules.

#### Scenario: unknown change disables keyed splice

- **WHEN** a frame's ChangeSet is `unknown` and its children carry
  declared keys
- **THEN** no subtree is spliced for the frame — the full conservative
  rebuild happens exactly as app-runtime-invalidation pins

#### Scenario: keys never enable the short-circuit

- **WHEN** a derived view is identity-equal to the last drawn view and
  the frame is known, and when a later unknown frame matches too
- **THEN** the known frame skips exactly as app-runtime-invalidation
  pins and the unknown frame still rebuilds regardless of keys

#### Scenario: duplicate keys degrade to rebuild

- **WHEN** two children of one container declare the same key
- **THEN** the first splices its key match and the second follows the
  positional/fresh rules — the drawn output equals a build of the same
  children with no keys at all

#### Scenario: a key never crosses containers

- **WHEN** a child's key matched under a different parent container in
  the previous frame
- **THEN** the child rebuilds (keyed matching is per-container)

### Requirement: Keys are app-declared plain data

A `keyed(key, drawable)` helper SHALL attach a declared key — a
non-empty string or a finite number — to a drawable as plain frozen
data the renderer reads, SHALL reject a non-primitive key, an empty
string, a non-finite number, or a group drawable loudly (a TypeError at
construction, mirroring the memo contract), SHALL NOT change the
drawable's drawn output (the key is metadata to every builder), and
children without keys SHALL keep app-runtime-invalidation's positional
rule unchanged.

#### Scenario: keyed attaches plain data

- **WHEN** an app wraps a row as `keyed("m-7", rowOf(item))` and the
  list is drawn twice with the row's inner Elem unchanged
- **THEN** the keyed draw's output equals the unkeyed row's output and
  the second frame splices the first frame's subtree by key — the
  identity subject is the inner drawable's Elem, never the wrapper

#### Scenario: a fresh wrapper splices against the inner Elem's identity

- **WHEN** the same child is derived twice as `keyed(k, x)` — two
  wrapper objects that are NOT identity-equal to each other — over an
  inner Elem `x` that is identity-stable across frames
- **THEN** both wrappers splice the previous frame's range for `k`
  against `x`'s Elem identity: `keyed(k, x) !== keyed(k, x)` per call,
  but the key locates the slot and the unwrapped Elem identity
  confirms the splice

#### Scenario: an unstable inner Elem rebuilds under a stable key

- **WHEN** a per-derive wrapper `keyed(item.id, rowOf(item))` meets a
  frame where `rowOf(item)` returns a fresh Elem (the memo boundary
  was not stable)
- **THEN** that child rebuilds — the wrapper is fresh every call by
  design, so Elem stability is owned by the memo boundary exactly as
  M1 requires of per-derive rows, never by the wrapper

#### Scenario: invalid keys are rejected loudly

- **WHEN** `keyed` is called with an object key, null, an empty string,
  NaN, or a group drawable
- **THEN** construction throws a TypeError and nothing is built

#### Scenario: unkeyed children keep the positional rule

- **WHEN** a frame's children carry no declared keys
- **THEN** reuse behaves exactly as app-runtime-invalidation pins —
  same-position identity splice, conservative rebuild otherwise

### Requirement: Keyed wrappers are transparent to the view model

A keyed wrapper SHALL be a first-class Elem that every view-model query
reads through to its inner drawable — origin and bounds equal the inner
node's, the wrapper's children are the inner drawable, makeNode rebuilds
through the keyed constructor, and the accessibility mirror walks
through to the inner node — so drawn output and geometry never depend on
the key. A keyed wrapper SHALL NOT be re-keyed: nesting keyed inside
keyed is a loud TypeError at construction.

#### Scenario: geometry reads through the wrapper

- **WHEN** a translate row with real extent is wrapped as `keyed("r", row)`
- **THEN** the wrapper's origin, bounds, width and height equal the inner
  node's, its children are exactly the inner drawable, and makeNode
  roundtrips the wrapper through the keyed constructor

#### Scenario: keyed rows are total Elem members

- **WHEN** a keyed row sits in a group among unkeyed nodes
- **THEN** isElem accepts the tree and the group's bounds equal the
  bounds of the same tree built with the unkeyed inner (the key is
  metadata)

#### Scenario: the a11y mirror walks through the wrapper

- **WHEN** a keyed row wraps a button
- **THEN** the accessibility tree exposes the button exactly as the
  unkeyed tree does

#### Scenario: nesting keyed is rejected loudly

- **WHEN** keyed is called with an already-keyed drawable
- **THEN** construction throws a TypeError — the renderer unwraps one
  level, so a nested wrapper could never identity-match and would
  silently always-build
