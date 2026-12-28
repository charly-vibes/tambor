/**
 * Purpose: the ./core stamp fixture (consolidate-public-surface 4.3) —
 *   the tutorial's from-scratch counter exactly as the README Quickstart
 *   and the guide tutorial teach it, importing the packaged subpath.
 * Responsibilities: one consumer module whose esbuild bundle IS the
 *   per-entry size the README stamps (tools/consumer-size.mjs reads it).
 * Rationale: the size a consumer ships is the reachable closure of what
 *   it imports — this fixture imports @charly-vibes/tambor/core only, so
 *   the stamp is the DOM-free core story, and the mount fixture adds
 *   ./spa on top of the same app.
 */

import {
  button,
  key,
  label,
  makeApp,
  root,
  verticalLayout,
  type Path,
} from "@charly-vibes/tambor/core";

interface CounterState {
  readonly n: number;
}

const $n: Path<CounterState, number> = key(root<CounterState>(), "n");

const effects = {
  add: (_ctx, path: Path<CounterState>, by: number) => [
    ["update", path, (n: number) => n + by],
  ],
};

const app = makeApp<CounterState>({
  state: { n: 0 },
  effects,
  view: (s) =>
    verticalLayout([label(`count ${s.n}`), button("+1", () => [["add", $n, 1]])]),
});

app.dispatch(["add", $n, 1]);
