# Tasks: portable-handlers

## 1. Refs and registry

- [ ] 1.1 Red: `defref(name, fn)` + `{ ref, with }` node dispatches with
      the same intents as the equivalent closure for a slider drag.
- [ ] 1.2 Red: an unregistered ref name fails loudly at dispatch (never a
      silent no-op).
- [ ] 1.3 Per-app registry; two apps on one page resolve their own refs.

## 2. Portability safety

- [ ] 2.1 Red: the serialization check flags a closure, a `Map`/`Set`
      prop, a `BigInt` prop and a live object (function-free but
      JSON-visible loss) — not functions alone.
- [ ] 2.2 `portable: true` fails early and names the offending path.

## 3. Component conversion

- [ ] 3.1 Parity harness: 36,000 random events per converted app, view
      JSON-round-tripped before each event, states equal to the closure
      build.
- [ ] 3.2 Convert slider, hover, checkbox, select, scrollview, counter,
      virtual_list, textarea (extended mode keeps its app-lent measure).
- [ ] 3.3 Red→green: textarea interpreter handles the `set` op
      (`edit.ts` table gains it; externalization stays for genuinely
      foreign intents).

## 4. canvas_layer

- [ ] 4.1 Named layer travels as { name, size, dataId }; receiver redraws
      from the id; unnamed layers reported non-portable, not broken.

## 5. by-key addressing

- [ ] 5.1 List-bearing converted components address rows via
      `by-key` (delete/update a row whose key is gone stops with
      `keyed-not-found` — never edits a neighbour).
- [ ] 5.2 Missing-key batch refusal (needs `make-effects-transactional`):
      no partial application before the stop. Blocked-by:
      make-effects-transactional execution.

## 6. Shipped-portable rule

- [ ] 6.1 Enforcement test walks every `src/components/*` view and fails
      if a component leaves its own closure when the caller passed none.

## 7. App-state closures removed

- [ ] 7.1 `top.ts` scroll drag: `ScrollState.scrollf` closure replaced by
      a ref; saved mid-drag state serializes.

## 8. Verification

- [ ] 8.1 Parity harness green for all converted components.
- [ ] 8.2 Full suite, types, lint, pretender green; docs bundle ratchet
      re-stamped per procedure if exceeded (todo view previously ~37 kB
      without payload sharing).
