## ADDED Requirements

### Requirement: Labels carry a typed font

A `label` SHALL accept an optional font of size, weight and family as
plain typed values, and SHALL pass it to the measure it was built under,
so that its bounds are the measure of its text in that font.

#### Scenario: font changes bounds

- **WHEN** the same text is built as a plain label and as a label with a
  larger font under one font-aware measure
- **THEN** the label with the font has the larger bounds

#### Scenario: inspection shows the font

- **WHEN** a label with a font is inspected
- **THEN** its report carries the font, and a plain label's report has no
  font field

### Requirement: Style fields add no node type

Shadow, filled outline, clip radius and rotation pivot SHALL be optional
typed fields of `rounded-rectangle`, `path`, `scissor` and `rotate`, the
Node union SHALL gain no tag, and no node SHALL carry a CSS declaration
string. `makeNode`, `setWidth` and `setHeight` SHALL keep these fields.

#### Scenario: resize keeps the shadow

- **WHEN** the width of a shadowed rounded rectangle is set
- **THEN** the new node has the new width and the same shadow

### Requirement: Style geometry

A shadow and a filled outline SHALL NOT change a node's bounds. The
bounds of a `rotate` with a pivot SHALL be the per-axis maximum of its
children's box corners turned about the pivot, floored at 0.

#### Scenario: shadow is outside bounds

- **WHEN** a rounded rectangle has a shadow offset and blur
- **THEN** its bounds equal those of the same rectangle without one

#### Scenario: centre pivot quarter turn

- **WHEN** a 40 by 20 rectangle is rotated a quarter turn about its centre
- **THEN** the bounds are 30 by 30
