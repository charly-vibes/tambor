## ADDED Requirements

### Requirement: Styled nodes keep geometry across backends

Every backend SHALL draw each node that carries a style field, at the
same placement and in the same paint order as without it. A backend SHALL
omit only the paint detail its target cannot express: the canvas raster
omits font weight, font family and shadow blur, and the text backend
omits all style fields except the rotation pivot, keeping its rectangular
clip. No node SHALL be drawn by the DOM backend alone.

#### Scenario: canvas draws a sized label

- **WHEN** a label with a font is drawn on the canvas backend
- **THEN** its ink fills the label's measured box

#### Scenario: text backend keeps the characters

- **WHEN** a label with a font is drawn on the text backend
- **THEN** its characters appear as for a plain label

### Requirement: Labels draw in their font

The DOM backend SHALL emit a label's font size, weight and family on its
text element, leaving an omitted weight or family to the host.

#### Scenario: DOM font styles

- **WHEN** a label with size 24 and weight 700 is drawn on the DOM backend
- **THEN** its element has that size and weight and no family of its own

### Requirement: Filled boxes follow their outline

A filled rounded rectangle SHALL be painted inside its rounded outline on
the canvas and DOM backends, with its corners unpainted. A shadow SHALL
be cast by a filled rounded rectangle, offset in the shadow color and
painted beneath the box, and SHALL NOT be cast by a stroke-only one.

#### Scenario: corner stays clear

- **WHEN** a filled rounded rectangle with a nonzero radius is drawn
- **THEN** the pixel at its corner is unpainted on canvas, and on the DOM
  the ink is on the rounded element and on no square wrapper

#### Scenario: shadow beneath the box

- **WHEN** a filled box with a shadow offset down and right is drawn
- **THEN** the shadow color shows past the bottom-right edge and the box
  color covers the overlap

### Requirement: Filled paths

A path marked filled SHALL be painted as a closed polygon in the
inherited color: filled in fill mode, stroked closed in stroke mode, and
both in stroke-and-fill mode. An unmarked path SHALL be stroked as before.

#### Scenario: polygon interior is painted

- **WHEN** a filled triangle is drawn on the canvas or DOM backend
- **THEN** a point inside it takes the inherited color

### Requirement: Rounded clip

A `scissor` with a radius SHALL clip its children to the rounded outline
on the DOM backend, and on the canvas backend under translation and
scale.

#### Scenario: round window

- **WHEN** a filled square is drawn inside a scissor whose radius is half
  its side
- **THEN** the corners are clipped and the centre is painted

### Requirement: Pivoted rotation

A `rotate` with a pivot SHALL turn its children about that point on every
backend and SHALL leave the transform stack balanced.

#### Scenario: pivot stays put

- **WHEN** children are drawn under a rotation about a pivot
- **THEN** content at the pivot is drawn where it is without the rotation
