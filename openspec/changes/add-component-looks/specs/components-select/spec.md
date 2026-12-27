## MODIFIED Requirements

### Requirement: row_visuals

Each dropdown row SHALL draw the fill and label tokens its look
(`src/components/select/row.look`) gives for its selected and hovered
state. The selected row SHALL have the accent fill with an on-accent
label, hovered or not. A hovered, unselected row SHALL have the hover
fill. In the light scheme these are [0, 0.42, 1], white and
[0.976, 0.976, 0.976]. Every row label SHALL meet the WCAG AA 4.5:1
text floor against its row's fill in both color schemes.

The deployed scenario [[components.select.p_row_visuals]] continues to
verify this requirement at archive time.

#### Scenario: p_row_visuals

- **WHEN** selected and hovered rows
- **THEN** fills and label colors match
- **VERIFIES** [[components.select.p_row_visuals]]
