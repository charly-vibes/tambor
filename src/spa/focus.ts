// Purpose: the SPA focus plumbing (tambor-e5n) — the request-focus
//   effect and the focus view-context entry the mount relies on.
// Responsibilities: focusEffects(surface) builds one mount's
//   request-focus effect map: it sets the focus state the textarea
//   handlers emit against (FOCUS_PATH, the corpus ::context/focus
//   location) and focuses that mount's surface so keydown/paste events
//   flow into the corpus (request_focus_apply); focusContext(state)
//   builds the view-context focus entry (focus_ctx: context.focus is
//   the state at FOCUS_PATH) for the app view to merge.
// Rationale: textarea handlers emit ["request-focus", textPath]
//   (components/textarea/handlers.ts) and makeApp never puts FOCUS_KEY
//   in the view context. makeTopApp owns the corpus click-away/scroll
//   wires, but its nested event layers are unroutable in the SPA
//   (mount.ts rationale), so the mount installs request-focus and the
//   context entry only (tambor-e5n scope; wheel/global-mousemove are
//   tambor-gov). The effect is mount plumbing closed over that mount's
//   surface, so two mounts on one page never focus each other's.
//   Programmatic restoration path — a native click focuses a real
//   <textarea> by itself, this covers focus set from anywhere else.

import type { EffectMap, ViewFn } from "../effects/dispatch.ts";
import { FOCUS_PATH } from "../app/top.ts";
import { select } from "../effects/paths.ts";

/** The minimal surface capability the effect needs: DOM focus. */
export interface FocusSurface {
  focus(): void;
}

/** The request-focus effect of one mount, focusing its surface. */
export function focusEffects(surface: FocusSurface): EffectMap {
  return {
    "request-focus": (dispatch, ...raw: unknown[]) => {
      dispatch(["set", FOCUS_PATH, raw[0] ?? null]);
      surface.focus();
    },
  };
}

/** The view-context focus entry: the state at the corpus focus path. */
export function focusContext(state: unknown): { focus: unknown } {
  return { focus: select(state, FOCUS_PATH) };
}

/** The SPA view wrapper: merges the focus context entry into whatever
 * context makeApp built (makeApp only injects the container size) so
 * views that read context.focus (the textarea's contextual focus)
 * see the state the request-focus effect set (focus_ctx). */
export function spaFocusView(view: ViewFn): ViewFn {
  return (state, context) => view(state, { ...context, ...focusContext(state) });
}
