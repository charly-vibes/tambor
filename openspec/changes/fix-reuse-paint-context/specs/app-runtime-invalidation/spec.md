## ADDED Requirements

### Requirement: Per-child reuse requires an equal inherited paint context

The DOM backend SHALL reuse a previous frame's subtree (positional or
keyed match) only when the child's inherited paint context (ink,
stroke ink, with-style mode, stroke width) equals the context that
subtree was built under, and SHALL otherwise rebuild the child, so a
`known` frame renders what an `unknown` frame renders for the same
view. Identity is necessary but not sufficient for reuse.

#### Scenario: colour change under a stable child

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  child under a `with-color` whose colour differs from the previous
  frame's
- **THEN** the child is rebuilt and paints the new colour, matching
  the output of an `unknown`-ChangeSet rebuild of the same view

#### Scenario: style or stroke width change under a stable child

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  shape under a `with-style` mode or `with-stroke-width` value that
  differs from the previous frame's
- **THEN** the shape is rebuilt with the new mode or width

#### Scenario: unchanged context still reuses

- **WHEN** a frame with a `known` ChangeSet draws an identity-stable
  child at the same position under a (possibly fresh) wrapper whose
  inherited paint context equals the previous frame's
- **THEN** the child's previous elements are reused with the same
  element references and no DOM mutation inside the subtree

#### Scenario: keyed move under a changed context

- **WHEN** identity-stable keyed rows are reordered in the same frame
  that their enclosing `with-color` changes colour
- **THEN** every row is rebuilt with the new colour, the container's
  child order equals the view order, and no element from the previous
  colour remains in the container
