/**
 * Purpose: the ./core + ./spa stamp fixture (consolidate-public-surface
 *   4.3) — the tutorial's counter plus the browser mount, the second
 *   per-entry size the README stamps.
 * Responsibilities: the same consumer app as counter-core.ts, mounted
 *   through @charly-vibes/tambor/spa exactly as the docs teach (real
 *   Document/HTMLElement, default container fit).
 * Rationale: the mount entry is the browser story — the fixture shows the
 *   DELTA a consumer pays for mounting (the ./spa barrel and its backend),
 *   measured against the same app on ./core alone.
 */

import { mount } from "@charly-vibes/tambor/spa";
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

mount(document, document.getElementById("app")!, () => app);
