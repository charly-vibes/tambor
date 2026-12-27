# Tasks: add-component-looks

A working implementation of sections 2 and 3 exists as patches 0002 and
0003 of catitas conversation `fc611661` (`catitas locate fc611661`, then
`artifacts/`). Nothing from it is on `main`; every box below is open.

## 1. Readable row in both schemes

- [ ] 1.1 Red: a hovered, unselected row's label and fill meet 4.5:1 in
      light and dark (today 1.06:1 in dark).
- [ ] 1.2 Tokens `hover` (light as pinned, dark [0.2, 0.2, 0.23]) and
      `on-accent` (white in both), mirrored in `index.html` and
      `tests/e2e/gallery.html`.
- [ ] 1.3 Green: `list.ts` reads both through `ambientColor`; the
      `HOVER_FILL` and `WHITE` literals are gone. Light output unchanged.

## 2. Looks tool, with the select row as first user

- [ ] 2.1 Red→Green: order independence, ambiguity, undefined states and
      contrast (`tests/looks.test.ts`).
- [ ] 2.2 Typed generator and committed `row-look_generated.ts`.
- [ ] 2.3 `row.law` and `row.look` replace the color branches in
      `list.ts`; the drawn colors equal those of section 1.

## 3. Gates

- [ ] 3.1 `looks check` in pre-commit and CI.
- [ ] 3.2 `looks gate` on pull requests, tested in a scratch git repo.
- [ ] 3.3 ESLint rule against color literals in `src/components`.
      Exceptions until converted: `src/components/hover/hover.ts` and
      `src/components/textarea/textarea.ts`.

## 4. Verification and archive

- [ ] 4.1 Browser: in both schemes, hovering each row of the open
      dropdown keeps every row visible and its label at 4.5:1 or better
      (needs the row-loss fix, `tambor-col3`).
- [ ] 4.2 `ah check`, `ah sync --check` and
      `openspec validate add-component-looks --strict`.
- [ ] 4.3 Require human review of `*.law`, `looks.scope`, `tools/looks/`.
- [ ] 4.4 Decide whether to convert the next component (button, after
      `tambor-xtc`).
- [ ] 4.5 On archive: sync `row_visuals` and refresh its contract.
