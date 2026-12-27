# Add component looks

## Why

Which color a component uses in which state is decided by `if / else`
order inside each component. Nothing lists the states, so nothing checks
them all.

- A hovered dropdown row paints the fixed light gray
  [0.976, 0.976, 0.976] in both schemes while its label follows the
  scheme. In dark the pair measured 1.06:1 in the built gallery (rgb(242,
  242, 242) on rgb(249, 249, 249)); WCAG AA asks 4.5:1.
- The visual audit runs the dark scheme but never hovers
  (`tests/e2e/visual-audit.spec.ts`), so it cannot see this.
- `components.select.row_visuals` pins that gray as a literal, with no
  scheme.
- Part of `tambor-pz6`: select and textarea already read theme roles, but
  the hover fills in `select/list.ts` and `hover/hover.ts` and three
  colors in `textarea/textarea.ts` are still literals.

## What Changes

- **Looks tool** (`tools/looks`): a law names a component's states, slots
  and contrast floors; a look says which token each slot uses in each
  state. Every state must resolve to exactly one token. The tool generates
  a typed lookup that is committed and compared exactly.
- **Select row** is the first user: `row.law`, `row.look` and the
  generated `row-look_generated.ts` replace the color branches in `list.ts`.
- **Two tokens**: `hover` (light as pinned, dark [0.2, 0.2, 0.23]) and
  `on-accent` (white in both).
- **Gates**: `looks check` in pre-commit and CI; `looks gate` on pull
  requests; an ESLint rule against color literals in `src/components`.

## Non-goals

- No runtime dependency, no CSS framework, no change to layout, handlers
  or hover state.
- Buttons wait for `tambor-xtc`: `buildButton` ignores the threaded ink.
- `withColor` still takes a color value, not a token.

## Impact

- **Affected specs**: `components-select` (`row_visuals`), MODIFIED.
- **Affected code**: `src/components/select/list.ts`, `src/ui/theme.ts`,
  `src/ui/ambient-theme.ts`, both palette pages, `eslint.config.js`,
  `lefthook.yml`, `.github/workflows/ci.yml`.
- **Light scheme**: unchanged. **Dark scheme**: the hovered row fill.
- **Requires** Node 22.18+ for the tool (it loads `theme.ts` directly).
- **Order**: the readable row (tasks section 1) stands alone and lands
  first. The browser check (4.1) needs `tambor-col3`, because hovering
  currently removes every row but the last.
- **Prior work**: patches 0002 and 0003 of catitas conversation
  `fc611661` implement the tool and gates. They stack on patch 0001. The
  docs size constant in `tests/helpers/docs-delivery-budget.ts` conflicts
  if another patch has re-recorded it; measure and record it again.
