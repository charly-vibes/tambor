/**
 * Purpose: the quickstart sample (consolidate-public-surface 4.2) — the
 *   from-scratch counter the tutorial composes: a plain state interface, a
 *   typed path, an effect map whose argument types close app.dispatch, a
 *   pure view and the typed makeApp that ties them together. node imports
 *   it directly through native type stripping, so it uses erasable syntax
 *   only and explicit .ts extension specifiers.
 * Responsibilities: export `run` — the documented entry the tutorial prose
 *   composes toward — plus the arc exports (state, view, effects, paths)
 *   the steps name in order: state → path → effects → view → app.
 * Rationale: the tutorial teaches the packaged surface in guide code
 *   fences (compiled in CI by tests/surface-consumer-compile.test.ts
 *   against @charly-vibes/tambor); this sample is the same app in
 *   repo-relative form so the substance gate can node-import and RUN it
 *   (the run() export) without a package install.
 */

import { makeApp } from "../../../src/effects/dispatch.ts";
import { key, root } from "../../../src/effects/paths.ts";
import { button, label } from "../../../src/views/nodes.ts";
import { verticalLayout } from "../../../src/views/layout.ts";
import type { Path } from "../../../src/effects/paths.ts";
import type { EffectMap } from "../../../src/effects/dispatch.ts";
import type { Elem } from "../../../src/views/model.ts";

/** The state is a plain interface; `n` is the whole story. */
export interface CounterState {
  readonly n: number;
}

/** The initial state: a fresh counter starts at 0. */
export function state(): CounterState {
  return { n: 0 };
}

/** The typed path to the count: narrows to the property type
 * (typing.model p-path-key). */
export const $n: Path<CounterState, number> = key(root<CounterState>(), "n");

/** The app's effects: the map's argument types close app.dispatch to
 * exactly this union — an undeclared effect is a compile error. */
export const effects = {
  add: (_ctx, path: Path<CounterState>, by: number) => [
    ["update", path, (n: number) => n + by],
  ],
} satisfies EffectMap;

/** The view is a pure function of state: a label and a button whose
 * pointer-down returns the add effect carrying the count's path. */
export function view(s: CounterState): Elem {
  return verticalLayout([
    label(`count ${s.n}`),
    button("+1", () => [["add", $n, 1]]),
  ]);
}

/** The documented entry: one working counter — dispatch applies the add
 * effect once, then the view re-derives from the new state. */
export function run(): Elem {
  const app = makeApp<CounterState>({ state: state(), effects, view });
  app.dispatch(["add", $n, 1]);
  return app.view();
}
