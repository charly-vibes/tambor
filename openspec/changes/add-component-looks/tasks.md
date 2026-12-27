# Tasks: add-component-looks

## 1. Law/look schema + checker

- [ ] 1.1 Red: a `.look` with two incomparable most-specific regions for one
      slot is rejected as AMBIGUOUS (never tie-broken).
- [ ] 1.2 Red: a `.look` cell naming an unknown slot or token is rejected.
- [ ] 1.3 Red: a partial table (a reachable cell with no value) is rejected
      as not total.
- [ ] 1.4 Red: a fg/bg pair below 4.5:1 in either scheme is rejected with
      the measured ratio in the error.
- [ ] 1.5 Green: the checker passes a well-formed `row.law` + `row.look`
      and prints the cell count.

## 2. Compiler

- [ ] 2.1 Emit a typed `rowLook(context)` function returning token names
      only (no raw colours, no CSS).
- [ ] 2.2 Equal looks compile to identical output (pure refactor = zero
      byte diff) — pin with a test.

## 3. Theme tokens

- [ ] 3.1 Add `hoverFill` (own dark value) and `onAccent` to
      `src/ui/theme.ts` and `src/ui/ambient-theme.ts`.
- [ ] 3.2 Both HTML demo pages carry the new CSS variables
      (`theme-css-sync` exact match).

## 4. Select row conversion

- [ ] 4.1 `row.law` + `row.look` for the dropdown row (selected, hovered).
- [ ] 4.2 `list.ts` consumes the generated look; the `HOVER_FILL` literal
      is deleted.
- [ ] 4.3 `SELECTED_FILL` reads the ambient scheme instead of hardcoded
      `"light"` (`list.ts:49`).
- [ ] 4.4 Light-mode golden contracts unchanged; dark-hover pixels fixed
      (regenerate goldens deliberately where the dark fix changes them).

## 5. Spec re-pin

- [ ] 5.1 `row_visuals` floors replace literals (delta in this change).

## 6. Gates

- [ ] 6.1 Pre-commit `looks check` wired into the hook chain.
- [ ] 6.2 ESLint: no colour literals in `src/components`
      (`select/hover.ts`, `textarea.ts` exempt until converted).
- [ ] 6.3 `looks.scope` PR gate: each changed colour state needs a scope
      line; CI compares the PR diff against it.
- [ ] 6.4 CODEOWNERS (or equivalent review rule) on `*.law`, `*.look`
      scope files and `tools/looks/`.

## 7. Verification

- [ ] 7.1 Browser probe: contrast ≥ 4.5:1 for hovered and selected rows in
      both schemes; hover/leave cycles leave all rows visible.
- [ ] 7.2 Unit suite, types, lint, pretender green; visual audit green
      (or failing only on pre-existing main failures).
