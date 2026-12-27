## MODIFIED Requirements

### Requirement: row_visuals

The dropdown row's visuals SHALL be derived from a total look table
(`row.look`) over its declared context axes (selected, hovered), where
every cell names a theme token, and the derived fills and label colours
SHALL meet the WCAG AA 4.5:1 text floor in BOTH the light and dark
schemes. Literal colour values in the row builder are rejected by the
looks checker and the lint gate.

#### Scenario: hovered row in the dark scheme is readable

- **WHEN** the pointer hovers an unselected dropdown row in the dark
  scheme
- **THEN** the row's fill and label come from the look table's hovered
  cell — a token carrying its own dark value — and the pair meets 4.5:1

#### Scenario: selected row follows the ambient scheme

- **WHEN** the selected row renders in either scheme
- **THEN** its fill comes from the accent token read through the ambient
  scheme (no hardcoded scheme argument) and its label from `onAccent`

#### Scenario: light-mode output unchanged

- **WHEN** the compiled look renders in the light scheme
- **THEN** the selected fill/label and hovered fill match the previously
  pinned light-mode values, and golden contracts re-pin only where the
  dark-scheme fix changes pixels
