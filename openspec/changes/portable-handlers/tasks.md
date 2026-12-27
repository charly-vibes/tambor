# Tasks: portable handlers

## 1. The ref

- [ ] 1.1 Red→Green: `ref`, `defref` and `fnOf`: closure, list and ref
      forms; an unknown name throws and names itself.
- [ ] 1.2 Red→Green: `makeApp({ refs })`: per-app registry, duplicate
      names throw, two apps may give one name different meanings.
- [ ] 1.3 Red→Green: `env` carries `inner`, `measure` and `now`.

## 2. Accept refs everywhere

- [ ] 2.1 Red→Green: router: handler, button, wrap, bubble, intercept.
      A ref that returns nothing lets the event fall through.
- [ ] 2.2 Red→Green: `update` and `filter`; path equality compares refs
      by value.
- [ ] 2.3 Red→Green: `start-scroll`; scroll-state survives
      `structuredClone` in the middle of a drag.

## 3. Convert the components

- [ ] 3.1 Counter, checkbox, hover, select, slider. Rewrite the tests
      that call intent functions so they assert the resulting state.
- [ ] 3.2 Scrollview, scrollbars, virtual list.
- [ ] 3.3 Teach `applyTextareaIntents` `set` first. Then the textarea,
      both profiles; one shared `with` per textarea.
- [ ] 3.4 Todo example, file selector.
- [ ] 3.5 Red→Green: every component in `src/components` renders with no
      closure of its own. The test lists the directory, so a new
      component without a case fails.
- [ ] 3.6 Red→Green: named canvas layer: the node is JSON-safe, the host
      redraws it, and unchanged data is not rasterized again.

## 4. Carry and check

- [ ] 4.1 Red→Green: `closures(view)` and `makeApp({ portable: true })`.
- [ ] 4.2 Red→Green: `toJson` and `fromJson` with lent measures, an allow
      list for refs and effects, and `check(data)`.
- [ ] 4.3 Parity property: for every converted component, random events
      through a JSON round trip end in the same state as without it.
      Require a minimum number of state changes, so that a run in which
      nothing happens fails.

## 5. Views older than the state

- [ ] 5.1 Give todo rows an id and address them with `by-key`.
- [ ] 5.2 Red→Green: property: remove or reorder rows after a view was
      made, then send it an event. Only the row it showed may change.
- [ ] 5.3 Red→Green: an intent for a missing row changes nothing and is
      reported (after `make-effects-transactional`).

## 6. Close out

- [ ] 6.1 Raise the docs shell ceiling with the measured size.
- [ ] 6.2 Guide page: closure or ref, and how to store a view.
