// Purpose: named control keys never compose text (tambor-jwhb) — the
//   keydown normalisation refuses every named non-printable key.
// Responsibilities: for each named key (Tab, Escape, Delete, Home, End,
//   PageUp, F5) the normalised keydown produces no paste-like clipboard
//   insertion; Delete/Home/End forward as the named keys the textarea
//   vocabulary speaks ("delete", "home", "end"); a plain letter still
//   composes text, Enter still forwards "enter", and a modified letter
//   (Ctrl+S) is refused as text too.
// Rationale: openspec/specs/backend-render/spec.md (key_normalisation)
//   is the design authority; the textarea handlers
//   (src/components/textarea/handlers.ts, buffer-edit.ts) supply the
//   vocabulary: delete-forward and move-to-line-start/end exist, so
//   Delete/Home/End forward as names; the rest has no intent and is
//   refused. Tests run against normalizeDOMEvent directly.

import { describe, expect, it } from "vitest";

import { normalizeDOMEvent } from "../src/render/input.ts";
import type { SimEvent } from "../src/render/domsim.ts";

function keydown(key: string, mods: Partial<SimEvent> = {}): SimEvent {
  return { type: "keydown", key, ...mods };
}

describe("named control keys never compose text (tambor-jwhb)", () => {
  // Keys with no intent in the editor vocabulary are refused entirely.
  const refused = ["Tab", "Escape", "PageUp", "PageDown", "Insert", "F5", "F12"];
  for (const key of refused) {
    it(`refuses ${key}`, () => {
      expect(normalizeDOMEvent(keydown(key), [0, 0])).toBeNull();
    });
  }

  it("refuses Ctrl+S as text (no paste-like insertion)", () => {
    const event = normalizeDOMEvent(keydown("s", { ctrlKey: true }), [0, 0]);
    expect(event?.type).not.toBe("clipboard");
  });

  // Keys the textarea vocabulary speaks forward as named key-presses.
  const named: readonly [string, string][] = [
    ["Delete", "delete"],
    ["Home", "home"],
    ["End", "end"],
  ];
  for (const [raw, key] of named) {
    it(`forwards ${raw} as "${key}"`, () => {
      expect(normalizeDOMEvent(keydown(raw), [0, 0])).toEqual({
        type: "key-press",
        key,
        mods: [],
      });
    });
  }

  it("still composes plain letters as text", () => {
    expect(normalizeDOMEvent(keydown("a"), [0, 0])).toEqual({
      type: "key-press",
      key: "a",
      mods: [],
    });
  });

  it("still forwards Enter as the named key", () => {
    expect(normalizeDOMEvent(keydown("Enter"), [0, 0])).toEqual({
      type: "key-press",
      key: "enter",
      mods: [],
    });
  });
});
