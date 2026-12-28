// Purpose: the gallery editor demo (tambor-72m task 10.1) — a
//   multi-line markdown textarea mounted in the extended editing
//   profile: grapheme-aware cursor, shift-select, ctrl+z undo,
//   goal-column vertical movement and click placement on lower lines.
// Responsibilities: createEditorApp — the makeApp wire over a seeded
//   markdown state; editorHandler routes the extended editing intents
//   through applyTextareaIntents (the buffer-backed application seam)
//   and everything else through the builtins; the buffer geometry is
//   data at the view (the 16px line box alone — widths come from the
//   host's label measure) and editorMetrics builds the same geometry
//   for the handler's intent application from the SAME measure the
//   layout uses (text_measure_injected — design D3's mitigation: the
//   measure that lays the text out is the one the goal-column moves and
//   the hit-test consume). The view holds no closures, so the demo
//   survives toJson/assertPortable (tambor-uro).
// Rationale: the demo is mounting plumbing in the notebook's shape —
//   the view is spaFocusView-wrapped so the corpus request-focus effect
//   (registered per mount by the SPA input surface) flows to the
//   textarea as context focus, and every edit rides app.dispatch so the
//   mount's draw wire stays the only path (tambor-a45). The SEED buffer
//   is hard-wrapped to short lines: the view paints it as one unwrapped
//   label, so the seed text — not a textarea change — is what keeps the
//   drawn box inside the 300 px demo root.

import {
  defaultHandler,
  makeApp,
  type App,
  type HandlerContext,
  type StateHandler,
} from "../../src/effects/dispatch.ts";
import type { Intent } from "../../src/views/model.ts";
import { applyTextareaIntents, initialTextareaExtra } from "../../src/components/textarea/edit.ts";
import { textarea, textareaRefs } from "../../src/components/textarea/textarea.ts";
import { type Metrics } from "../../src/components/textarea/buffer.ts";
import { currentLabelMeasure } from "../../src/label.ts";
import type { Elem } from "../../src/views/model.ts";
import type { Path } from "../../src/effects/paths.ts";
import { VIEWPORT } from "../gallery/viewport.ts";
import { spaFocusView } from "../../src/spa/focus.ts";

// The state: text and focus in app state (text_state_split), the
// extended profile's goal x and undo history in the textarea-state
// extra map (extended_state_placement).
export interface EditorState {
  readonly text: string | null;
  readonly "textarea-state": ReturnType<typeof initialTextareaExtra>;
}

const TEXT_PATH: Path = [["keypath", "text"]];
const EXTRA_PATH: Path = [["keypath", "textarea-state"]];

// The seeded markdown: multi-line, with an accented word (a combining
// mark under NFC-free typing) and a ZWJ family emoji, so the demo shows
// cluster-aware cursor movement and deletion. Every line is hard-wrapped
// to at most 34 characters: the painter draws the whole buffer as ONE
// label and the textarea does not wrap, so a longer line would overdraw
// the demo's 300 px root.
const SEED = [
  "# slide deck",
  "",
  "- café — édité",
  "- family 👨‍👩‍👧 flag 🇺🇸",
  "",
  "Click a line, then:",
  "shift+arrows select,",
  "ctrl+z undo, up and down",
  "keep the column.",
].join("\n");

// The editing intents the extended textarea emits and the handler routes
// through the buffer-backed interpreter (the clipboard effects are
// builtins, request-focus is a registry effect — neither lands here).
const EDIT_INTENTS: ReadonlySet<string> = new Set([
  "insert-text",
  "insert-newline",
  "delete-backward",
  "delete-forward",
  "backward-char",
  "forward-char",
  "previous-line",
  "next-line",
  "backward-word",
  "forward-word",
  "move-to-line-start",
  "move-to-line-end",
  "move-to-document-start",
  "move-to-document-end",
  "select-all",
  "undo",
  "redo",
]);

// The line pitch of the textarea: the 16px line box the emitted span
// renders. Headless (no configured measure) widths fall to the unit
// default, matching the tests.
const LINE_HEIGHT = 16;

// The buffer geometry the handler's intent application consumes: the
// width measure is the label measure the layout itself uses (so x goals
// and click placement agree with what is drawn). The view passes the
// line pitch alone — the textarea takes the widths from the host's
// label measure at event time, the same source.
function editorMetrics(): Metrics {
  const measure = currentLabelMeasure();
  return { measure: (text: string) => measure(text)[0], lineHeight: LINE_HEIGHT };
}

// The makeApp handler: editing intents route through the extended
// interpreter, the rest through the builtins (the notebook pattern).
function editorHandler(): StateHandler {
  return (state, effects, ctx: HandlerContext) => {
    let s: unknown = state;
    for (const effect of effects) {
      if (EDIT_INTENTS.has(effect[0] as string)) {
        s = applyTextareaIntents(s, [effect as Intent], {
          profile: "extended",
          metrics: editorMetrics(),
        }).state;
        continue;
      }
      s = defaultHandler(s, [effect], ctx);
    }
    return s;
  };
}

// The demo view: one extended-profile textarea bound to the app state;
// the focus comes from the spaFocusView context (focus_ctx).
function editorView(state: unknown, context: { focus?: unknown }): Elem {
  const s = state as EditorState;
  return textarea({
    text: s.text,
    textPath: TEXT_PATH,
    extraPath: EXTRA_PATH,
    state: s["textarea-state"],
    focus: context.focus ?? null,
    font: null,
    profile: "extended",
    // the line pitch as data (tambor-uro): multi-line click placement
    // resolves through the buffer's hit-test over the host's label
    // measure, and the view stays portable — no closures
    metrics: { lineHeight: LINE_HEIGHT },
  }) as Elem;
}

// The gallery-mountable app (the registry's load() resolves this).
export function createEditorApp(): App {
  return makeApp({
    view: spaFocusView(editorView),
    state: { text: SEED, "textarea-state": initialTextareaExtra() } as EditorState,
    handler: editorHandler(),
    refs: [textareaRefs],
    backend: { containerSize: VIEWPORT },
  });
}
