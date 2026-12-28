---
id: state.paths
kind: intent
statement: "THE path system SHALL address locations in the state tree with composable navigators and support select, set, update and delete over them immutably."
---

# state.paths

## Purpose

Port of the Specter subset that `membrane.component/path->spec` understands, plus the `ATOM`, `ALL`, `FIRST`, `LAST`, `MAP-VALS`, `META` and `END` special symbols. A path is an array whose elements are navigators, and nested arrays flatten. Navigators are typed data (`["keypath", "todos"]`, `["filter", pred]`) composed into `Path<S, T>` (typing.model typed_path), so effects that carry paths stay plain data. The `filter` navigator is Specter's `filterer`: the todo example depends on it so that editing or deleting a row in a filtered list changes the underlying list.

## Constraints

| id | kind | expr | traces_to |
|----|------|------|-----------|
| keypath_select | invariant | select(state, [keypath k1, keypath k2]) equals state[k1][k2], and undefined when any step is absent | [[state.paths]] |
| immutable_update | invariant | set, update and delete never mutate their input and return a new root | [[state.paths]] |
| structural_sharing | invariant | branches not on the updated path keep reference equality | [[state.paths]] |
| nth_navigator | invariant | nth(i) selects element i of a sequence, and on a map seq-nth(i) selects the i-th entry as a pair that keeps its map shape when written back | [[state.paths]] |
| entry_key_value | invariant | within a map entry pair, nth(0) addresses the key and nth(1) addresses the value | [[state.paths]] |
| filter_selects_subseq | invariant | filter(pred) selects the sub-sequence of matching elements, where a keyword predicate means truthiness of that field | [[state.paths]] |
| filter_merges_back | invariant | updating through filter(pred) rewrites matching elements in their original positions and leaves non-matching elements untouched | [[state.paths]] |
| filter_delete_removes | invariant | deleting an element through filter(pred) removes exactly that element from the underlying sequence | [[state.paths]] |
| take_drop_ranges | invariant | take(n) addresses the prefix of length min(n, count) and drop(n) the suffix from n, both writable | [[state.paths]] |
| nil_to_val | invariant | nilToVal(v) reads nil as v and writes through unchanged otherwise | [[state.paths]] |
| keypath_list | invariant | keypathList(ks) behaves like nested keypath steps, as get-in does | [[state.paths]] |
| collect_one | invariant | collectOne(path) prepends the value at path to the arguments of the update function, and several collectOne steps preserve their order | [[state.paths]] |
| nested_paths_flatten | invariant | a path containing nested path arrays behaves as their concatenation | [[state.paths]] |
| rest_args_map | invariant | restArgsMap views a flat key-value list as a map and writes back as a flat list | [[state.paths]] |
| delete_removes | invariant | deleting at a map key removes the key and at a sequence index splices the element | [[state.paths]] |
| special_navigators | invariant | ALL visits every element, FIRST and LAST address the ends, MAP_VALS visits map values, END addresses the insertion point after the last element, META addresses metadata | [[state.paths]] |
| path_serialisable | invariant | a path is a plain array, and JSON-serialisable except for navigators that hold a function, namely filter with a function predicate | [[state.paths]] |
| unknown_navigator_throws | invariant | an unrecognised navigator name raises an error naming it | [[state.paths]] |

## Model

### States

- `unresolved`
- `selected`
- `written`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_select | unresolved | selected | [[state.paths.keypath_select]] |
| t_write | selected | written | [[state.paths.immutable_update]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_select | unit | [[state.paths.keypath_select]] | random nested state | select matches direct indexing |
| p_immut | unit | [[state.paths.immutable_update]] | random updates | input deep-equals its prior snapshot |
| p_share | unit | [[state.paths.structural_sharing]] | random updates | sibling branches are reference-equal |
| p_nth | unit | [[state.paths.nth_navigator]] | maps and vectors | map entries written back keep a map |
| p_entry | unit | [[state.paths.entry_key_value]] | map obj with a and b | nth(0) of the first entry selects the key and nth(1) the value |
| p_filter_select | unit | [[state.paths.filter_selects_subseq]] | todos with mixed complete flags | the active filter selects exactly the incomplete todos |
| p_filter_merge | unit | [[state.paths.filter_merges_back]] | todos first second third with third complete | updating the second visible active todo changes original index 1 |
| p_filter_delete | unit | [[state.paths.filter_delete_removes]] | the same todos | deleting the second visible active todo leaves first and third |
| p_take_drop | unit | [[state.paths.take_drop_ranges]] | random n and sequences | take and drop address disjoint covering ranges |
| p_nil_val | unit | [[state.paths.nil_to_val]] | nil leaves | reads return the default |
| p_keypath_list | unit | [[state.paths.keypath_list]] | random key lists | equals nested keypath steps |
| p_collect | unit | [[state.paths.collect_one]] | cursor and select-cursor and text paths | the function is called with cursor, select-cursor, text in that order |
| p_flatten | unit | [[state.paths.nested_paths_flatten]] | random nested paths | selects equal the flat path |
| p_rest_args | unit | [[state.paths.rest_args_map]] | key-value lists | round-trip is lossless |
| p_delete | unit | [[state.paths.delete_removes]] | random keys and indices | key is absent or element is spliced |
| p_special | unit | [[state.paths.special_navigators]] | ALL, FIRST, LAST, MAP_VALS, END | each addresses its documented location |
| p_ser | unit | [[state.paths.path_serialisable]] | random paths | JSON round-trip is lossless for paths without a function predicate, and a keyword-style filter round-trips |
| p_unknown | unit | [[state.paths.unknown_navigator_throws]] | a bogus navigator | an error naming it is raised |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated scenario;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_select

- **WHEN** random nested state
- **THEN** select matches direct indexing
- **VERIFIES** [[state.paths.p_select]]

#### Scenario: p_immut

- **WHEN** random updates
- **THEN** input deep-equals its prior snapshot
- **VERIFIES** [[state.paths.p_immut]]

#### Scenario: p_share

- **WHEN** random updates
- **THEN** sibling branches are reference-equal
- **VERIFIES** [[state.paths.p_share]]

#### Scenario: p_nth

- **WHEN** maps and vectors
- **THEN** map entries written back keep a map
- **VERIFIES** [[state.paths.p_nth]]

#### Scenario: p_entry

- **WHEN** map obj with a and b
- **THEN** nth(0) of the first entry selects the key and nth(1) the value
- **VERIFIES** [[state.paths.p_entry]]

#### Scenario: p_filter_select

- **WHEN** todos with mixed complete flags
- **THEN** the active filter selects exactly the incomplete todos
- **VERIFIES** [[state.paths.p_filter_select]]

#### Scenario: p_filter_merge

- **WHEN** todos first second third with third complete
- **THEN** updating the second visible active todo changes original index 1
- **VERIFIES** [[state.paths.p_filter_merge]]

#### Scenario: p_filter_delete

- **WHEN** the same todos
- **THEN** deleting the second visible active todo leaves first and third
- **VERIFIES** [[state.paths.p_filter_delete]]

#### Scenario: p_take_drop

- **WHEN** random n and sequences
- **THEN** take and drop address disjoint covering ranges
- **VERIFIES** [[state.paths.p_take_drop]]

#### Scenario: p_nil_val

- **WHEN** nil leaves
- **THEN** reads return the default
- **VERIFIES** [[state.paths.p_nil_val]]

#### Scenario: p_keypath_list

- **WHEN** random key lists
- **THEN** equals nested keypath steps
- **VERIFIES** [[state.paths.p_keypath_list]]

#### Scenario: p_collect

- **WHEN** cursor and select-cursor and text paths
- **THEN** the function is called with cursor, select-cursor, text in that order
- **VERIFIES** [[state.paths.p_collect]]

#### Scenario: p_flatten

- **WHEN** random nested paths
- **THEN** selects equal the flat path
- **VERIFIES** [[state.paths.p_flatten]]

#### Scenario: p_rest_args

- **WHEN** key-value lists
- **THEN** round-trip is lossless
- **VERIFIES** [[state.paths.p_rest_args]]

#### Scenario: p_delete

- **WHEN** random keys and indices
- **THEN** key is absent or element is spliced
- **VERIFIES** [[state.paths.p_delete]]

#### Scenario: p_special

- **WHEN** ALL, FIRST, LAST, MAP_VALS, END
- **THEN** each addresses its documented location
- **VERIFIES** [[state.paths.p_special]]

#### Scenario: p_ser

- **WHEN** random paths
- **THEN** JSON round-trip is lossless for paths without a function predicate, and a keyword-style filter round-trips
- **VERIFIES** [[state.paths.p_ser]]

#### Scenario: p_unknown

- **WHEN** a bogus navigator
- **THEN** an error naming it is raised
- **VERIFIES** [[state.paths.p_unknown]]

### Requirement: Filter predicates may be refs

The `filter` navigator SHALL accept a ref in place of its predicate. Two
paths that differ only in object identity of equal refs SHALL compare
equal.

#### Scenario: equal filtered paths

- **WHEN** a view is derived twice from the same state and each builds a
  path through the same filter ref
- **THEN** the two paths compare equal and select the same element

### Requirement: Stale views cannot change another item

Shipped components and examples SHALL address rows that carry an id with
the `by-key` navigator. An intent from a received view whose row no
longer exists SHALL leave the state unchanged and SHALL be reported to
the host.

#### Scenario: the list changed after the view was made

- **WHEN** a view shows rows 1, 2 and 3, row 1 is then removed, and the
  delete button of row 2 in that view is pressed
- **THEN** row 2 is removed and row 3 remains

#### Scenario: the row is gone

- **WHEN** the delete button of a row that was already removed is pressed
- **THEN** the state is unchanged and the host is told which row was
  missing

#### Scenario: an extra-only stale intent is refused whole

- **WHEN** the row is gone and a stale intent writes only that row's
  `::extra` scratch through the row's by-key path
- **THEN** the batch is refused whole and the host is told which row was
  missing

### Requirement: Keyed element addressing

The path system SHALL provide `["by-key", field, value]`, addressing
the unique element of a sequence whose `field` property equals `value`
(Object.is): select continues into the matched element; update/set
write through it preserving position, shape and structural sharing;
delete splices it; `value` is a primitive
(path_serialisable alignment). Matching is exactly-one in select and
write alike: keyed-not-found when absent or on a non-sequence target,
keyed-ambiguous when several match.

#### Scenario: select by id

- **WHEN** selecting `["keypath", "messages"], ["by-key", "id",
  "m-2"], ["keypath", "text"]`
- **THEN** the matched message's text is returned

#### Scenario: addressing is stable across insert

- **WHEN** a message is inserted above and the same by-key path updates
  the same logical message
- **THEN** the update lands on that message at its new index, the
  sequence shape is preserved, and the other messages keep their
  identity (structural sharing)

#### Scenario: delete splices the matched element

- **WHEN** deleting through a by-key step
- **THEN** the matched element is spliced from the sequence and the
  remaining elements keep their identity

#### Scenario: missing id fails loudly

- **WHEN** no element of the sequence matches the key
- **THEN** the walk throws keyed-not-found carrying the field and the
  value — never a silent empty select and never a write elsewhere

#### Scenario: duplicate ids fail as ambiguous

- **WHEN** several elements of the sequence match the key
- **THEN** the walk throws keyed-ambiguous rather than addressing an
  arbitrary match
