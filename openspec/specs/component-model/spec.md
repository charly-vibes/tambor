---
id: component.model
kind: intent
statement: "THE component system SHALL let a component declare props through one map argument and give every prop a value, a path, an optional default and an optional contextual source."
---

# component.model

## Purpose

Port of `defui` (`component.cljc`) as exercised by `defui_test.clj`. A component takes exactly one argument, a symbol or a map with `:keys`, `:or` and `:as`. In TypeScript that is one props object whose type is inferred (typing.model component_generic and dollar_keys_derived). Every declared key `k` has a value `k` and a path `$k`. Two keys are implicit: `extra` (per-call-site scratch state such as hover flags and scroll offsets, stored under `::extra` of the parent) and `context` (state shared down the whole tree, such as `focus`). A key tagged `contextual` takes its value from `context[k]` and its path from `[$context, keypath k]`; textarea uses it for `focus`. In `defui_test`, `child` has props `a`, `b`, `c` with `a` defaulting to 42 and `c` contextual; `parent` calls `(child m)` with a non-literal map.

## Constraints

| id | kind | expr | traces_to |
|----|------|------|-----------|
| single_map_arg | invariant | a component declaration has exactly one parameter, either a symbol or a map pattern, and anything else is rejected at definition time | [[component.model]] |
| prop_has_path | invariant | for every declared prop p the component receives both p and dollar p | [[component.model]] |
| path_resolves | invariant | select(state, dollar p) deep-equals p at render time | [[component.model]] |
| implicit_extra_context | invariant | every component also receives extra and context with their paths, even when not declared | [[component.model]] |
| defaults_applied | invariant | when a prop is absent or nil and a default is declared the default is the value, and the path carries a nilToVal step | [[component.model]] |
| contextual_source | invariant | a contextual prop reads its value from context[p] and its path is the context path plus keypath p, and the call site cannot override it | [[component.model]] |
| as_binding_whole_map | invariant | an as name is bound to the complete props map including filled-in defaults | [[component.model]] |
| literal_call_paths | invariant | when called with a literal map, each key's path is the path expression written for it, and an explicit dollar key in the map wins | [[component.model]] |
| nonliteral_call_fill | invariant | when called with a non-literal map value m, each missing dollar key is filled from m when m contains the key and from the call site extra otherwise | [[component.model]] |
| nonliteral_missing_vals | invariant | for a non-literal call, missing values are filled from extra, then from the default, and contextual values from context | [[component.model]] |
| call_site_identity | invariant | the extra of a child is addressed by a key derived from the sorted explicit prop paths, so the same call site keeps the same extra across renders and different call sites get different extra | [[component.model]] |
| render_pure | invariant | render depends only on props, path values, extra and context | [[component.model]] |
| render_cached | advisory | an equal props map yields a cached render keyed by component identity plus props, never shared between distinct components regardless of their names, and redefining a component resets only that component's cache | [[component.model]] |
| event_forwarding | invariant | a component forwards pointer, key, key-event and global-move events to its rendered view, and answers the has-* queries from it | [[component.model]] |
| clipboard_forwarding | advisory | the original leaves clipboard events unforwarded by default and the port forwards them so that textarea copy and paste work | [[component.model]] |
| sizing_props | invariant | a component declaring width or height as props supports setWidth and setHeight by assoc, and stretch flags are read from its stretch props | [[component.model]] |
| recursive_components | invariant | a component may call itself and the derivation treats the recursive call as a component call | [[component.model]] |

## Model

### States

- `declared`
- `rendered`
- `cached`

### Transitions

| id | from | to | guard |
|----|------|----|-------|
| t_render | declared | rendered | [[component.model.render_pure]] |
| t_cache | rendered | cached | [[component.model.path_resolves]] |
| t_redefine | cached | declared | [[component.model.single_map_arg]] |

## Properties

| id | kind | derives_from | generator | predicate |
|----|------|--------------|-----------|-----------|
| p_single_arg | unit | [[component.model.single_map_arg]] | two-parameter and zero-parameter declarations | both are rejected |
| p_prop_path | unit | [[component.model.prop_has_path]] | random prop sets | every prop has a path counterpart |
| p_path_get | unit | [[component.model.path_resolves]] | random state and paths | select equals the prop value |
| p_implicit | unit | [[component.model.implicit_extra_context]] | a component that declares neither | extra, context and their paths are present |
| p_defaults | unit | [[component.model.defaults_applied]] | child with a defaulting to 42 and parent m empty | mouse-down returns data with a equal 42 and b nil |
| p_contextual | unit | [[component.model.contextual_source]] | context focus 42 with parent m empty | c is nil because context has no c, and with context c 13 it reads 13 with path context then c |
| p_as_map | unit | [[component.model.as_binding_whole_map]] | child called with b 42 | the as map contains a 42, b 42 and extra |
| p_literal_call | unit | [[component.model.literal_call_paths]] | literal map with explicit dollar key | the explicit path wins |
| p_nonliteral | unit | [[component.model.nonliteral_call_fill]] | m a 12 and has-default 4 | a has path m then a and b falls back to extra |
| p_nonliteral_vals | unit | [[component.model.nonliteral_missing_vals]] | m with missing keys and context is-context 13 | has-default is 42 when absent, is-context is 13, all from the right source |
| p_identity | unit | [[component.model.call_site_identity]] | two call sites with different args | extra keys differ and are stable across renders |
| p_render_pure | unit | [[component.model.render_pure]] | same inputs twice | outputs deep-equal |
| p_cache | unit | [[component.model.render_cached]] | repeat render then redefine | second render reuses the first, and redefinition clears the cache |
| p_forward | unit | [[component.model.event_forwarding]] | events at a component | the rendered view's handlers receive them |
| p_clipboard | unit | [[component.model.clipboard_forwarding]] | copy event at a textarea component | the selected text effect is emitted |
| p_sizing | unit | [[component.model.sizing_props]] | component with width prop | setWidth returns a component with the new width prop |
| p_recursive | unit | [[component.model.recursive_components]] | a tree component | the recursion renders to the data depth |

## Requirements

### Requirement: Property coverage mirror

Every property row SHALL be verified by exactly one dedicated scenario;
`ah sync` derives one contract per VERIFIES link.

#### Scenario: p_single_arg

- **WHEN** two-parameter and zero-parameter declarations
- **THEN** both are rejected
- **VERIFIES** [[component.model.p_single_arg]]

#### Scenario: p_prop_path

- **WHEN** random prop sets
- **THEN** every prop has a path counterpart
- **VERIFIES** [[component.model.p_prop_path]]

#### Scenario: p_path_get

- **WHEN** random state and paths
- **THEN** select equals the prop value
- **VERIFIES** [[component.model.p_path_get]]

#### Scenario: p_implicit

- **WHEN** a component that declares neither
- **THEN** extra, context and their paths are present
- **VERIFIES** [[component.model.p_implicit]]

#### Scenario: p_defaults

- **WHEN** child with a defaulting to 42 and parent m empty
- **THEN** mouse-down returns data with a equal 42 and b nil
- **VERIFIES** [[component.model.p_defaults]]

#### Scenario: p_contextual

- **WHEN** context focus 42 with parent m empty
- **THEN** c is nil because context has no c, and with context c 13 it reads 13 with path context then c
- **VERIFIES** [[component.model.p_contextual]]

#### Scenario: p_as_map

- **WHEN** child called with b 42
- **THEN** the as map contains a 42, b 42 and extra
- **VERIFIES** [[component.model.p_as_map]]

#### Scenario: p_literal_call

- **WHEN** literal map with explicit dollar key
- **THEN** the explicit path wins
- **VERIFIES** [[component.model.p_literal_call]]

#### Scenario: p_nonliteral

- **WHEN** m a 12 and has-default 4
- **THEN** a has path m then a and b falls back to extra
- **VERIFIES** [[component.model.p_nonliteral]]

#### Scenario: p_nonliteral_vals

- **WHEN** m with missing keys and context is-context 13
- **THEN** has-default is 42 when absent, is-context is 13, all from the right source
- **VERIFIES** [[component.model.p_nonliteral_vals]]

#### Scenario: p_identity

- **WHEN** two call sites with different args
- **THEN** extra keys differ and are stable across renders
- **VERIFIES** [[component.model.p_identity]]

#### Scenario: p_render_pure

- **WHEN** same inputs twice
- **THEN** outputs deep-equal
- **VERIFIES** [[component.model.p_render_pure]]

#### Scenario: p_forward

- **WHEN** events at a component
- **THEN** the rendered view's handlers receive them
- **VERIFIES** [[component.model.p_forward]]

#### Scenario: p_clipboard

- **WHEN** copy event at a textarea component
- **THEN** the selected text effect is emitted
- **VERIFIES** [[component.model.p_clipboard]]

#### Scenario: p_sizing

- **WHEN** component with width prop
- **THEN** setWidth returns a component with the new width prop
- **VERIFIES** [[component.model.p_sizing]]

#### Scenario: p_recursive

- **WHEN** a tree component
- **THEN** the recursion renders to the data depth
- **VERIFIES** [[component.model.p_recursive]]

### Requirement: render_cached

An equal props map SHALL yield a cached render keyed by component
IDENTITY plus props — the cache SHALL NOT be shared between distinct
components regardless of their names — and redefining a component
SHALL reset only THAT component's cache, leaving every other
component's cached renders in place. (Membrane fidelity: membrane keys
its cache by the component's namespaced Var, which is identity; the
port's name string was the divergence this removes.)

#### Scenario: p_cache

- **WHEN** a component renders twice with an equal props map and is
  then redefined
- **THEN** the second render reuses the first, the redefinition
  clears that component's cache, and a differently-named component
  whose name collides never observes another component's cached
  render
- **VERIFIES** [[component.model.p_cache]]

#### Scenario: same-name components do not share renders

- **WHEN** two distinct components are both named `Row` and render
  different bodies for equal props maps
- **THEN** each call resolves its own body — neither observes the
  other's cached render

#### Scenario: redefinition is scoped

- **WHEN** component A is redefined while component B holds cached
  renders
- **THEN** A's cache is empty and B's cached renders are still served
