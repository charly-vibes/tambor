## ADDED Requirements

### Requirement: A canvas layer can be described as data

A canvas layer created with a name and given a data id SHALL produce a
node holding only the registered drawing name, the size and that id. The
host SHALL find the data and draw the layer. A layer created without a
name SHALL behave as before and SHALL be reported as not portable.

#### Scenario: a layer survives a round trip

- **WHEN** a view with a named layer passes through JSON and the host has
  that drawing and its data
- **THEN** the layer paints the same pixels as without the round trip

#### Scenario: unchanged data is not drawn again

- **WHEN** a view with a named layer is received twice and the data
  behind its id has not changed
- **THEN** the layer is rasterized once

#### Scenario: a mounted layer follows its data

- **WHEN** a mounted app's data behind a layer id changes while the view
  holds the same layer node
- **THEN** the mount shows the new pixels
