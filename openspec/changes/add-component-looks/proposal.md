# Add component looks

## Why

Component colours are literals the theme cannot reach and gates cannot see.

- `HOVER_FILL` in `src/components/select/list.ts:50` is a fixed
  `[0.976, 0.976, 0.976]`. In the dark scheme the hovered row paints a
  near-white fill under the theme-following label — measured 1.06:1 in the
  running demo (2026-12-25 probe). The deployed `row_visuals` requirement
  (`openspec/specs/components-select/spec.md:23`) pins that literal, so the
  fix requires a spec change by construction.
- `buildButton` ignores ink entirely (`src/render/dom-painters.ts:162-186`,
  `_ctx` unused — `tambor-xtc`), and `tambor-pz6` records that the
  `src/ui/theme.ts` token table has zero consumers in components.
- `cssVarColor` guesses tokens back from raw colours
  (`src/ui/ambient-theme.ts:171`), which only works while no two tokens
  share a value, and its own comment excludes `background`.
- Nothing rejects a new literal: an agent (or a refactor) can introduce
  colours that bypass both the theme and every visual audit, which only
  samples rendered screens and never hovers.

A per-component look — a total table from slot × context to token, checked
for totality, ambiguity and contrast, compiled to plain TypeScript that
names tokens only — closes the gap for the first component and gives
coding agents a language they cannot drift out of.

## What Changes

- `tools/looks`: `.law` files (slots, context axes, tokens, invariants —
  human-owned) + `.look` files (the table — agent-editable). A checker
  rejects unknown slots/tokens, partial tables, ambiguous most-specific
  regions, and contrast below 4.5:1 in either scheme. A compiler emits a
  typed `rowLook({ selected, hovered })` function returning token names
  only.
- Two new theme tokens: a hover fill with its own dark value, and
  `onAccent` for the selected-row label (the two colours `cssVarColor`
  currently cannot name).
- The select dropdown row converts first: `row.law` + `row.look`, and
  `list.ts` consumes the generated look. Light-mode output is unchanged;
  dark hover is fixed. `SELECTED_FILL`'s hardcoded `"light"` scheme read
  (`list.ts:49`) is corrected to the ambient scheme in the same pass.
- Gates: pre-commit `looks check`; an ESLint rule rejecting colour
  literals in `src/components` (select `hover.ts` and `textarea.ts` are
  exempt until converted); a per-PR `looks.scope` file listing the changed
  cells a PR is allowed to touch.
- `row_visuals` re-pinned from literals to floors: rows follow their look
  and meet 4.5:1 in both schemes.

## Dependencies

- The dropdown redraw defect (rows vanishing on hover, tracked as its own
  bead) must land first so the converted row is reliably testable.
- The button conversion waits on `tambor-xtc` (`buildButton` must read
  ink first).

## Impact

- Affected specs: `components-select` (`row_visuals` MODIFIED — floors
  replace literals).
- Affected code: new `tools/looks/`; `src/ui/theme.ts` and
  `src/ui/ambient-theme.ts` (two tokens); `src/components/select/list.ts`;
  ESLint config; pre-commit hook; CI gate.
- Bundle budget: generated looks add bytes to any consuming shell; the
  docs-shell ratchet is re-stamped per the `tools/gates` procedure only if
  the docs bundle consumes a look (not expected for the select row).
