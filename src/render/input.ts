// Purpose: the input normalisation the backends share — keyboard key
//   normalisation and raw DOM event to TamborEvent conversion.
// Responsibilities: normalizeKey (printable keys become one-character
//   strings, Enter/Backspace/arrows/Delete/Home/End become the named
//   keys, other named control keys are refused, modifiers alone
//   produce nothing), globalMove (the mouse-move-global that
//   follows a pointer move or stands for the pointer leaving) and
//   normalizeDOMEvent (pointer events become mouse events at the
//   position minus the canvas origin with the pressed modifiers,
//   button-down state and pointerType threaded on, key
//   events forward their normalised key with the mods — ctrl/cmd+c/x
//   become the clipboard copy/cut sentinels and multi-char IME keys
//   become paste-like clipboard insertions — paste becomes a clipboard
//   event carrying the string).
// Rationale: openspec/specs/backend-render/spec.md is the design authority —
//   key_normalisation ("printable keys become one-character strings
//   and Enter, Backspace and the four arrows become the named keys
//   enter, backspace, up, down, left and right, and modifier keys
//   alone produce nothing") and input_forwarded ("raw pointer, wheel,
//   key and clipboard events are normalised and forwarded with
//   coordinates in view space"). The event shapes are
//   src/events/event.ts's (pointer_unified); the position here is
//   view space: the device position minus the canvas bounding-rect
//   origin. Global moves follow openspec/specs/event-model
//   (global_move_all, capability_queries) and components-hover, which
//   detects leaving by them. No behavior beyond the corpus.

import { hasMouseMoveGlobal } from "../events/dispatch.ts";
import type { Mods, PointerType, TamborEvent } from "../events/event.ts";
import type { Elem, Vec2 } from "../views/model.ts";
import type { SimEvent } from "./domsim.ts";
import type { AnyDraw } from "../views/transforms.ts";

// The modifier keys: pressed alone they produce nothing
// (key_normalisation). Exported so the SPA's key guard can exclude
// them from the multi-char text path too (tambor-hyw).
export const MODIFIER_KEYS: readonly string[] = ["Shift", "Control", "Alt", "Meta", "CapsLock"];

// The named control keys with no intent in the editor vocabulary
// (tambor-jwhb): key_normalisation never composes one into text, so
// normalizeKeydown refuses them entirely. Enter/Backspace/the arrows/
// Delete/Home/End are named keys instead; CapsLock is a modifier; the
// KeyboardEvent names outside these are IME composition output, which
// stays on the text path.
export const CONTROL_KEYS: readonly string[] = [
  "Tab", "Escape", "PageUp", "PageDown", "Insert",
  "ScrollLock", "Pause", "ContextMenu", "PrintScreen", "NumLock", "Clear", "Help",
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
];

// The marker normalizeKey returns for a refused control key. A unique
// string, never a real key name.
export const REFUSED_KEY = "\u0000refused";

// The raw KeyboardEvent.key names that forward as corpus named keys:
// the corpus keys (key_normalisation) plus Delete/Home/End, the names
// the textarea vocabulary speaks (buffer-edit.ts: delete-forward,
// move-to-line-start/end).
const NAMED_KEYS: Readonly<Record<string, string>> = {
  Enter: "enter",
  Backspace: "backspace",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Delete: "delete",
  Home: "home",
  End: "end",
};

// The key a raw KeyboardEvent.key forwards as, null when the key
// produces no event, or REFUSED_KEY for a named control key that must
// not compose text (key_normalisation).
export function normalizeKey(key: string): string | null {
  const named = NAMED_KEYS[key];
  if (named !== undefined) return named;
  // modifiers alone produce nothing
  if (MODIFIER_KEYS.includes(key)) return null;
  // printable keys become one-character strings
  if (key.length === 1) return key;
  // named control keys without vocabulary are refused, never composed
  // text (tambor-jwhb); other multi-char keys stay on the IME text path
  if (CONTROL_KEYS.includes(key)) return REFUSED_KEY;
  return null;
}

// The modifier names a raw event's pressed flags map onto (tambor-hyw):
// ctrl/cmd/shift/alt ride along on the corpus event's mods field, so
// Ctrl+C reaches components as a distinct event, not a plain c.
function modsOf(raw: SimEvent): Mods {
  const mods: string[] = [];
  if (raw.ctrlKey) mods.push("ctrl");
  if (raw.metaKey) mods.push("meta");
  if (raw.shiftKey) mods.push("shift");
  if (raw.altKey) mods.push("alt");
  return mods;
}

// Keys that report no usable key (Android/IME artifacts) — dropped,
// the committed text arrives via the composition path instead.
const DROP_KEYS: readonly string[] = ["Unidentified", "Process", "Dead"];

// A raw DOM event after view-space translation, or null when it
// produces no event (a modifier key, an unhandled type, a ctrl/cmd+v
// keydown — the native paste event follows it).
export function normalizeDOMEvent(raw: SimEvent, origin: Vec2): TamborEvent | null {
  switch (raw.type) {
    case "pointerdown":
    case "pointermove":
    case "pointerup":
      return normalizePointer(raw, origin);
    case "keydown":
      return normalizeKeydown(raw);
    case "paste":
      return deepFreeze({ type: "clipboard", data: raw.text ?? "", mods: modsOf(raw) });
    default:
      return null;
  }
}

// The device behind a raw pointer event. Sources that name none
// (synthetic events, unknown hardware) count as the mouse.
export function pointerTypeOf(raw: { readonly pointerType?: unknown }): PointerType {
  return raw.pointerType === "touch" || raw.pointerType === "pen" ? raw.pointerType : "mouse";
}

// Where a pointer that left the surface is reported: outside every
// node, however far a translate has moved it.
const OUTSIDE: Vec2 = [-1e9, -1e9];

// The mouse-move-global a raw pointer event adds, or null. A
// pointermove repeats its position as a global move; a pointerleave
// sends one from outside every node so hover clears (hover_leave).
// While a button is held a leave keeps its true position: the gesture
// is still running and a drag must not jump to a far corner. view is
// the tree the move will be routed against; delivery is skipped when
// nothing in it listens (capability_queries), except while a button is
// held, because the press may have armed a handler (the slider's) that
// no frame has drawn yet.
export function globalMove(raw: SimEvent, origin: Vec2, view: () => AnyDraw): TamborEvent | null {
  if (raw.type !== "pointermove" && raw.type !== "pointerleave") return null;
  const held = (raw.buttons ?? 0) > 0;
  if (!held && !hasMouseMoveGlobal(view() as Elem)) return null;
  const pos = raw.type === "pointerleave" && !held ? OUTSIDE : viewPos(raw, origin);
  return pointerEvent("mouse-move-global", raw, pos, held);
}

function viewPos(raw: SimEvent, origin: Vec2): Vec2 {
  return [(raw.clientX ?? 0) - origin[0], (raw.clientY ?? 0) - origin[1]];
}

function pointerEvent(
  type: TamborEvent["type"],
  raw: SimEvent,
  pos: Vec2,
  down: boolean,
): TamborEvent {
  return deepFreeze({
    type,
    pos,
    button: 0,
    down,
    mods: modsOf(raw),
    pointerType: pointerTypeOf(raw),
  });
}

// Pointer events become mouse events at the position minus the canvas
// origin (input_forwarded).
function normalizePointer(raw: SimEvent, origin: Vec2): TamborEvent {
  const type =
    raw.type === "pointerdown" ? "mouse-down" : raw.type === "pointerup" ? "mouse-up" : "mouse-move";
  // the button-down state rides on pointermove too (tambor-hyw):
  // the router can distinguish a drag (buttons held) from a hover
  const down =
    raw.type === "pointerdown" ? true : raw.type === "pointerup" ? false : (raw.buttons ?? 0) > 0;
  return pointerEvent(type, raw, viewPos(raw, origin), down);
}

// Keydown forwarding: clipboard shortcuts first (tambor-hyw), then the
// normalised key, then multi-char IME composition text.
function normalizeKeydown(raw: SimEvent): TamborEvent | null {
  const mods = modsOf(raw);
  const key = raw.key === undefined ? null : normalizeKey(raw.key);
  // ctrl/cmd+c/x are the clipboard ops in the corpus shape the
  // textarea's clipboard rules already speak (copy/cut sentinels):
  // the SPA surface translates them instead of typing c/x into
  // text. ctrl/cmd+v produces nothing here — the native paste
  // event carrying the clipboard data follows it.
  if (mods.includes("ctrl") || mods.includes("meta")) {
    const shortcut = clipboardShortcut(key, mods);
    if (shortcut !== undefined) return shortcut;
  }
  if (key === REFUSED_KEY) return null;
  if (key !== null) return deepFreeze({ type: "key-press", key, mods });
  // Multi-char keys (IME composition output) are text, not key
  // names: they route as paste-like insertion (tambor-hyw).
  // Named control keys were already handled above; what is left
  // over at length > 1 is composed text or a dead-key artifact.
  return composedText(raw.key, mods);
}

// The clipboard event a ctrl/cmd-modified key forwards (copy/cut/v
// produce nothing), or undefined when the key is not a clipboard
// shortcut and forwarding continues down the normal path.
function clipboardShortcut(key: string | null, mods: Mods): TamborEvent | null | undefined {
  if (key === "c") return deepFreeze({ type: "clipboard", data: "copy", mods });
  if (key === "x") return deepFreeze({ type: "clipboard", data: "cut", mods });
  if (key === "v") return null;
  return undefined;
}

// A multi-char key becomes a paste-like clipboard insertion; a
// modifier or dropped key (Android/IME artifact) produces nothing.
function composedText(rawKey: unknown, mods: Mods): TamborEvent | null {
  if (
    typeof rawKey === "string" && rawKey.length > 1
    && !DROP_KEYS.includes(rawKey) && !MODIFIER_KEYS.includes(rawKey)
  ) {
    return deepFreeze({ type: "clipboard", data: rawKey, mods });
  }
  return null;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}
