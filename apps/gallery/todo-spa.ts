// Purpose: the original SPA todo mount (tambor-e2y) — a makeApp over
//   the todoApp view and todoState mounted through the corpus wire.
// Responsibilities: createTodoApp (todoEffects installed, so add-todo
//   applies; focus-context merged via spaFocusView)
//   and mountSpa(doc, container, opts?) — DomBackend with the realDomFactory
//   plus the spa mount's subscription loop (opts carries the
//   frame-coalescing mode, add-frame-coalescing D3); the mount pins the
//   gallery VIEWPORT size so the todo layout stays deterministic.
// Rationale: add-spa-delivery moved this wiring OUT of mount.ts —
//   mount.ts is the npm ./spa subpath and the initial SPA chunk; a
//   static todoApp import there pulled apps/examples/todo into every
//   initial chunk. The todo wiring is demo/example code: it lives
//   behind this module (imported by tests and nothing in the entry).
//   openspec/specs/example-todo/spec.md stays the design authority.

import { textareaEffects } from "../../src/components/textarea/effects.ts";
import { textareaRefs } from "../../src/components/textarea/textarea.ts";
import { todoApp, todoRefs, todoEffects, todoState, type TodoState } from "../examples/todo/todo.ts";
import { makeApp, type App } from "../../src/effects/dispatch.ts";
import { spaFocusView } from "../../src/spa/focus.ts";
import { VIEWPORT } from "../gallery/viewport.ts";
import { mount, type MountOptions, type SpaHandle } from "../../src/spa/mount.ts";
import type { HostDoc, HostElement } from "../../src/interop/domhost.ts";

// The focus entry is merged into the context the view sees (tambor-e5n):
// makeApp only injects the container size, so the mount wraps the view
// with the SPA's focus-context merge (focus_ctx) — the todoApp view
// reads context.focus for the textareas' focused state.
export function createTodoApp(): App {
  return makeApp({
    view: spaFocusView((state, context) =>
      todoApp(state as TodoState, context as { focus?: unknown })),
    state: todoState(),
    effects: [todoEffects, textareaEffects()],
    refs: [todoRefs, textareaRefs],
    backend: { containerSize: VIEWPORT },
  });
}

export function mountSpa(
  doc: HostDoc,
  container: HostElement,
  opts?: MountOptions,
): SpaHandle {
  return mount(doc, container, createTodoApp, { ...opts, size: opts?.size ?? VIEWPORT });
}
