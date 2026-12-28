/**
 * Purpose: the textarea's installable effect map — the app-level wiring
 *   every textarea-bearing app installs so the editing intents its views
 *   emit apply against the state instead of being dropped or reported.
 * Responsibilities: textareaEffects(options) builds one EffectMap over
 *   the editing vocabulary the handlers return (insert-text,
 *   insert-newline, delete-backward, delete-forward, the char, line and
 *   word moves, the document boundaries, select-all, undo and redo):
 *   each applier expands its intent into the builtin update that
 *   re-applies applyTextareaIntents at apply time, so the writes land
 *   through the interpreter's own path handling and every registered
 *   type stays known to the strict profile. The raw set and update
 *   writes the handlers return are builtins and stay with the default
 *   handler; request-focus and the clipboard effects are the mount's
 *   and the dispatcher's backend service.
 * Rationale: openspec/specs/components-textarea/spec.md is the design
 *   authority. compose_via_dispatch gives an applier no state, so the
 *   editing op runs where the state is at hand: inside the update the
 *   applier expands to (the root lens), applied by the default handler
 *   with the transaction's working state — sequential intents compose
 *   in order and the map stays plain data for makeApp's registry. One
 *   map serves every textarea of an app: the effect arguments carry
 *   each node's text and extra paths (text_state_split), so
 *   multi-textarea routing is data, not wiring. The editing profile
 *   (design D1) and the injected geometry (design D3) close over the
 *   factory's options — the selectEffects/numericEffects pattern for
 *   component-owned effect options.
 */

import type {
  EffectContext,
  EffectFn,
  EffectMap,
  Effect,
} from "../../effects/dispatch.ts";
import { root } from "../../effects/paths.ts";
import type { Intent } from "../../events/bubble.ts";
import { applyTextareaIntents, type TextareaIntentOptions } from "./edit.ts";

/** The editing intents the map registers: everything
 * applyTextareaIntents applies beyond the raw set and update writes
 * (builtins) and the external effects (request-focus, the clipboard
 * pair) that belong to the mount and the backend service. */
const EDITING: readonly string[] = [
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
];

/** One intent's applier: the expansion re-runs the interpreter at
 * apply time against the whole state and writes the result back at the
 * root, resolving the intent's ref-carrying arguments against the
 * dispatching app's registry host. */
function routed(type: string, options: TextareaIntentOptions): EffectFn {
  return (ctx: EffectContext, ...raw: unknown[]): readonly Effect[] => {
    const intent = [type, ...raw] as unknown as Intent;
    const apply = (state: unknown): unknown =>
      applyTextareaIntents(state, [intent], {
        profile: options.profile,
        metrics: options.metrics,
        refs: ctx.refs,
      }).state;
    return [["update", root(), apply]];
  };
}

/** The installable effect map for the textarea intents: an app composes
 * it beside its own maps in makeApp's effects list, calling it fresh per
 * app because the registry owns the entries it installs. */
export function textareaEffects(options: TextareaIntentOptions = {}): EffectMap {
  return Object.fromEntries(EDITING.map((type) => [type, routed(type, options)]));
}
