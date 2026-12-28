## ADDED Requirements

### Requirement: Rounded scissor clips pointer events to its outline

A position-bearing event outside the rounded outline of a `scissor` with
a radius SHALL produce no intents from its children.

#### Scenario: clipped corner is inert

- **WHEN** a press lands inside the rect of a rounded scissor but outside
  its outline, over a button
- **THEN** the button returns no intents

### Requirement: Pivoted rotation routes in the local frame

A position-bearing event descending through a `rotate` with a pivot SHALL
be inverse-rotated about that pivot before delivery to the children, and
indexed group delivery SHALL return the same intents as the linear walk
for turned content.

#### Scenario: tilted button fires where drawn

- **WHEN** a press lands on the drawn position of a button under a
  quarter turn about its centre
- **THEN** the button fires with the position in its own frame

#### Scenario: large group finds turned content

- **WHEN** a group of 64 or more children holds a button turned to
  negative coordinates and a press lands on it
- **THEN** the button fires as it does in a group below the threshold
