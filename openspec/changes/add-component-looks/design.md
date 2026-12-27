# Design: add-component-looks

## Decisions

### D1. Most specific region wins; no tie-break

A rule is `slot [@ states] = token`. In each state the rules with the
most constraints win. If the winners disagree, the look is rejected.
Rule order therefore never matters, and a rule can only change the states
it names. Rejected: last rule wins, which hides exactly the overlaps
(selected and hovered) that need a decision.

### D2. Generate committed TypeScript

The generated table's key type lists every state, and its token types are
literals, so a token that is not a `ThemeRole` fails `tsc` at
`ambientColor`. Rejected: parsing looks at run time, which would ship a
parser and move errors to the browser.

### D3. `src/ui/theme.ts` stays the palette authority

The tool reads values from it and stores none. A palette change re-runs
every contrast check.

### D4. `background` and `foreground` draw nothing in the row

They are the shell's own colors, so the surface shows through and the
label inherits its ink. This keeps the plain row's tree unchanged.

### D5. The gate checks permissions people can review

`looks gate` compares resolved tables with the base branch, so reordering
or rewriting rules is not a change. Each changed cell needs a line in a
`looks.scope` file that the branch adds or edits; files already on the
base authorize nothing. A law change needs its own `law` line.

The tool cannot know who wrote a scope file. An agent could write its own
permission, so `*.law`, `looks.scope` and `tools/looks/` need human
review; a CODEOWNERS entry is the natural way to require it.

## Risks

- The contrast floor covers the colors a law pairs up. It does not see
  sibling surfaces from other components; the visual audit still does.
- The ESLint rule catches `Color` constants and inline `withColor`
  literals, not a color assembled some other way.
- For one or two states the law and look are longer than the branches they
  replace. Judge the approach on the select row before converting more.
