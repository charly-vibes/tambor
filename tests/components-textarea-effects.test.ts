/**
 * Purpose: executable contract tests for the components-textarea effect
 *   map — the installable textareaEffects every textarea-bearing app
 *   installs instead of hand-rolling the editing-intent routing.
 * Responsibilities: pin that the map applies the editing intents through
 *   applyTextareaIntents at the paths each intent carries, under both
 *   editing profiles, that one installed map serves every textarea of an
 *   app (per-node paths), and that strict stays strict with it installed.
 * Rationale: openspec/specs/components-textarea/spec.md is the design
 *   authority. The map follows the selectEffects/numericEffects pattern:
 *   makeApp installs it as plain data, the appliers expand each intent
 *   into the builtin update that re-applies the interpreter's result,
 *   and every path argument stays app-shape-compatible (multi-textarea
 *   apps need only one map).
 */

import { expect, it } from "vitest";

import { makeApp, type App, type Profile } from "../src/effects/dispatch.ts";
import { textareaEffects } from "../src/components/textarea/effects.ts";
import {
  initialTextareaExtra,
  type TextareaExtra,
} from "../src/components/textarea/edit.ts";
import { EXTRA_PATH, TEXT_PATH } from "./helpers/textarea.ts";

interface EditorState {
  readonly text: string | null;
  readonly "textarea-state": TextareaExtra;
}

const stateOf = (
  text: string | null,
  over: Partial<TextareaExtra> = {},
): EditorState => ({ text, "textarea-state": initialTextareaExtra(over) });

type MakeAppOptions = Parameters<typeof makeApp>[0];

const textApp = (effects: MakeAppOptions["effects"], profile?: Profile): App =>
  makeApp({
    effects,
    view: () => null,
    state: stateOf("hello", { cursor: 2 }),
    ...(profile === undefined ? {} : { profile }),
  });

/**
 * p_effect_map — derives_from: components.textarea.effect_map
 * generator: text hello cursor 2, insert XY, backward-char, and a
 *   strict app with and without the map installed
 * predicate: the map applies the interpreter's writes at the carried
 *   paths; a strict app without the map throws on the same effects and
 *   still throws on an unknown type with the map installed
 */
it("p_effect_map: the map applies the editing intents a strict app would throw on", () => {
  const app = textApp(textareaEffects());
  app.dispatch(["insert-text", "XY", TEXT_PATH, EXTRA_PATH]);
  expect(app.getState()).toEqual(stateOf("heXYllo", { cursor: 4 }));
  app.dispatch(["backward-char", TEXT_PATH, EXTRA_PATH]);
  expect(app.getState()).toEqual(stateOf("heXYllo", { cursor: 3 }));

  // without the map the strict profile throws before anything applies
  const bare = textApp(undefined, "strict");
  expect(() => bare.dispatch(["insert-text", "XY", TEXT_PATH, EXTRA_PATH])).toThrow();

  // with the map installed strict stays strict on unknown types
  const strict = textApp(textareaEffects(), "strict");
  expect(() => strict.dispatch(["no-such-effect"])).toThrow();
  expect(strict.getState()).toEqual(stateOf("hello", { cursor: 2 }));
});

/**
 * p_effect_map_profiles — derives_from: components.textarea.effect_map_profiles
 * generator: the same insert and a buffer-only move under both profiles
 * predicate: extended routes the insert through the editor buffer
 *   (undo history recorded), membrane keeps the baseline op (no
 *   history); the buffer-only operations apply under both profiles,
 *   the vocabulary is registered either way
 */
it("p_effect_map_profiles: the declared profile picks the interpreter branch", () => {
  // extended routes the insert through the buffer and records history
  const extended = makeApp({
    effects: textareaEffects({ profile: "extended" }),
    view: () => null,
    state: stateOf("hello", { cursor: 2 }),
  } as MakeAppOptions);
  extended.dispatch(["insert-text", "X", TEXT_PATH, EXTRA_PATH]);
  const routed = extended.getState() as EditorState;
  expect(routed.text).toBe("heXllo");
  expect(routed["textarea-state"].cursor).toBe(3);
  expect(routed["textarea-state"].history.entries.length).toBeGreaterThan(0);

  // membrane keeps the baseline op: same text, no undo history
  const membrane = makeApp({
    effects: textareaEffects(),
    view: () => null,
    state: stateOf("hello", { cursor: 2 }),
    profile: "membrane",
  } as MakeAppOptions);
  membrane.dispatch(["insert-text", "X", TEXT_PATH, EXTRA_PATH]);
  const baseline = membrane.getState() as EditorState;
  expect(baseline.text).toBe("heXllo");
  expect(baseline["textarea-state"].cursor).toBe(3);
  expect(baseline["textarea-state"].history.entries.length).toBe(0);

  // the buffer-only operations apply under both profiles
  membrane.dispatch(["move-to-document-end", TEXT_PATH, EXTRA_PATH]);
  expect((membrane.getState() as EditorState)["textarea-state"].cursor).toBe(6);
});

/**
 * p_effect_map_paths — derives_from: components.textarea.effect_map_paths
 * generator: two textareas under distinct text/extra paths, one map
 * predicate: each intent edits only the node its carried paths address,
 *   and sequential intents in one batch compose in order
 */
it("p_effect_map_paths: one map serves every textarea through the carried paths", () => {
  const A_TEXT = [["keypath", "a"], ["keypath", "text"]] as const;
  const A_EXTRA = [["keypath", "a"], ["keypath", "textarea-state"]] as const;
  const B_TEXT = [["keypath", "b"], ["keypath", "text"]] as const;
  const B_EXTRA = [["keypath", "b"], ["keypath", "textarea-state"]] as const;
  const app = makeApp({
    effects: textareaEffects(),
    view: () => null,
    state: {
      a: { text: "one", "textarea-state": initialTextareaExtra({ cursor: 3 }) },
      b: { text: "two", "textarea-state": initialTextareaExtra({ cursor: 3 }) },
    },
  } as MakeAppOptions);
  app.dispatch([
    ["insert-text", "!", A_TEXT, A_EXTRA],
    ["delete-backward", B_TEXT, B_EXTRA],
  ]);
  const s = app.getState() as {
    a: EditorState;
    b: EditorState;
  };
  expect(s.a.text).toBe("one!");
  expect(s.a["textarea-state"].cursor).toBe(4);
  expect(s.b.text).toBe("tw");
  expect(s.b["textarea-state"].cursor).toBe(2);
});
