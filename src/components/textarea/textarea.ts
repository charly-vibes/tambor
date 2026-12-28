// Purpose: the textarea component — the basic_components.cljc port of
//   `textarea` (and its `textarea-light` variant).
// Responsibilities: the component view (bordered by default with
//   padding 5 on x and 2 on y and an ambient border-role stroke whose
//   light value is the 0.65 gray; the light variant has no border and
//   a 0.97 gray fill; a selection draws a highlight
//   over its range; a focused textarea draws a translucent gray
//   cursor), the frame that wraps the TEXT box, and the event handlers
//   that return the editing intents:
//   a pointer down inside yields request-focus followed by the cursor
//   effects (pointer_down_cursor), a pointer move with down-pos set
//   stores mpos (drag_tracks), key-press maps the named keys and
//   inserts any string while focused (key_map), and clipboard events
//   copy, cut and paste while focused (clipboard rules). The handlers are
//   refs (textareaRefs) over one shared `with`, so the view is data.
// Rationale: openspec/specs/components-textarea/spec.md is the design authority.
//   Frame contract (tambor-8xq7): the frame wraps the TEXT box — it is
//   sized from bounds([label(text)]), never from the cursor/selection
//   overlays, because overlay geometry is paint, not layout. Overlay
//   positions are additionally clamped to the label box, so a drawn
//   overlay can never grow the root (the only overhang is the 1-unit
//   caret width at the box's right edge, absorbed by the border
//   padding; the light variant has no padding, so there the caret can
//   extend the root by 1 unit). At corpus cell geometry the clamp is a
//   no-op.
//   Overlay geometry (tambor-av7k, resolved fork: measure-driven, not
//   backend-painted text-selection/text-cursor shapes — those are
//   outside the Elem union, so bounds() could not see them, and every
//   backend would have to re-derive line layout): with the optional
//   `overlayMetrics` prop ({ measure, lineHeight }, the same shape the
//   buffer's Metrics carries) the cursor sits at x = measure(prefix of
//   its line), y = lineIndex * lineHeight, and a selection renders one
//   one-unit-tall rect per touched line, each spanning that line's
//   selected pixel range. Lines come from a LineLayout (a text -> line
//   spans function); the newline layout is the only one today and the
//   soft-wrap change (tambor-3i9) substitutes its wrap points there
//   without touching the segment math. Without `overlayMetrics` the
//   layout is one whole-text span with the cell measure (1 char = 1
//   unit), which is exactly the historical index-space output
//   (selection_drawn, focus_by_path unchanged).
//   Focus is a path: the textarea is focused exactly when the context
//   focus deep-equals its text path (focus_by_path). Editing state is
//   split: text and focus are app state; cursor, select-cursor,
//   down-pos, mpos and last-click live in the textarea-state extra map
//   (text_state_split), so the ref data holds the current extra
//   map at render time and every edit they return is a data intent —
//   raw updates against the extra paths, or named editing effects that
//   carry their text and extra paths, all applied by
//   applyTextareaIntents. indexForPosition is a backend service
//   (backend.render.backend_contract) injected through the props; the
//   `now` prop is the clock for the double-click detector
//   (double_click_word), defaulting to the app's. Clipboard encoding: a clipboard event whose
//   data is "copy"/"cut" triggers the copy/cut op; any other data
//   string is a paste carrying its string (interim convention flagged
//   to the corpus owner).

import type { Intent } from "../../events/bubble.ts";
import { indexForPosition } from "../../render/backend.ts";
import { defref, ref, type RefDef, type RefEnv, type RefMap } from "../../refs.ts";
import { bounds, label, rectangle, onShared, translate, withColor, withStyle, type Color, type Elem, type Vec2 } from "../../views/model.ts";
import type { Path } from "../../effects/paths.ts";
import { samePath } from "../../effects/paths-core.ts";
import { ambientColor } from "../../render/ambient-theme.ts";
import { tokenValue } from "../../ui/theme.ts";
import { fixedMetrics, type Metrics } from "./buffer.ts";
import { DEFAULT_TEXTAREA_PROFILE, type TextareaExtra, type TextareaProfile } from "./edit.ts";
import { onClipboard, onKeyPress, onMouseDown, onMouseMove, onMouseUp, selectionRange, type TextareaCtx } from "./handlers.ts";

// The variants of border_default: bordered is the default.
export type TextareaVariant = "bordered" | "light";

// border_default colors. BORDER_COLOR is the light border token (the
// corpus value); the drawn stroke reads the ambient border role at
// render time (add-demo-visual-polish D6).
export const BORDER_COLOR: Color = tokenValue("border", "light");
export const LIGHT_FILL: Color = [0.97, 0.97, 0.97];

// selection_drawn: a selection draws a highlight over its range and a
// focused textarea draws a translucent gray cursor.
export const SELECTION_HIGHLIGHT: Color = [0.68, 0.85, 0.99, 0.5];
export const CURSOR_COLOR: Color = [0, 0, 0, 0.3];

// double_click_word thresholds and the double-click detector live in
// ./handlers.ts (exported from there since tambor-272).

export interface TextareaProps {
  /** the text being edited; nil before the first insert */
  readonly text: string | null;
  /** $text — the text's path in app state */
  readonly textPath: Path;
  /** the path of the textarea-state extra map */
  readonly extraPath: Path;
  /** the contextual focus value */
  readonly focus: unknown;
  /** the current textarea-state extra map */
  readonly state: TextareaExtra;
  /** opaque font handle for indexForPosition */
  readonly font: unknown;
  /** the backend service that turns a position into a character index;
   * omitted, the host's label measure hit-tests (which keeps the view
   * portable) */
  readonly indexForPosition?: (
    font: unknown,
    text: string,
    x: number,
    y: number,
  ) => number;
  /** the variant; bordered is the default (border_default) */
  readonly variant?: TextareaVariant;
  /** the clock for the double-click detector; defaults to the app's */
  readonly now?: number;
  /** the opt-in editing profile (design D1); defaults to "membrane" */
  readonly profile?: TextareaProfile;
  /** the injected geometry for the buffer's goal-column moves (design D3);
   * a line height alone takes the widths from the host's label measure */
  readonly metrics?: Metrics | Pick<Metrics, "lineHeight">;
  /**
   * the measure-driven overlay geometry (tambor-av7k): the cursor and
   * selection rects are placed by measure(line prefix) and
   * lineIndex * lineHeight; omitted, overlays use the cell geometry
   * (1 char = 1 unit on one whole-text line). Must agree with the
   * label measure's line geometry (same line pitch and per-line
   * widths): the label box comes from the configured label measure
   * while overlay rows come from this value, and a disagreeing pitch
   * makes rows clamp onto shared y positions (stacked, bounded paint)
   */
  readonly overlayMetrics?: Metrics;
}

// One laid-out line: the text index range [start, end) of its content.
// Lines are consecutive; a line's reach (the text it owns, including a
// consumed hard break) ends where the next line starts.
export interface LineSpan {
  readonly start: number;
  readonly end: number;
}

// A line layout: text -> ordered line spans. The substitution point for
// soft-wrap (tambor-3i9): wrap points become span boundaries.
export type LineLayout = (text: string) => readonly LineSpan[];

// Cell geometry: the whole text is one span (historical index space).
const wholeTextLayout: LineLayout = (text) => [{ start: 0, end: text.length }];

// Hard breaks only: one span per '\n'-separated line.
const newlineLayout: LineLayout = (text) => {
  const spans: LineSpan[] = [];
  let start = 0;
  for (let nl = text.indexOf("\n"); nl !== -1; nl = text.indexOf("\n", start)) {
    spans.push({ start, end: nl });
    start = nl + 1;
  }
  spans.push({ start, end: text.length });
  return spans;
};

// Cell metrics: 1 char = 1 unit, unit line pitch.
const cellMetrics: Metrics = { measure: (text) => text.length, lineHeight: 1 };

// The inputs every overlay shares: the layout, the metrics and the
// label box [width, height] the overlays are clamped to.
interface OverlayGeometry {
  readonly text: string;
  readonly spans: readonly LineSpan[];
  readonly metrics: Metrics;
  readonly box: Vec2;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// The x of text index `index` within span `span`: the measure of the
// line prefix, clamped to the label box.
function spanX(g: OverlayGeometry, span: LineSpan, index: number): number {
  const at = clamp(index, span.start, span.end);
  return clamp(g.metrics.measure(g.text.slice(span.start, at)), 0, g.box[0]);
}

// The y of line `lineIndex`, clamped so a one-unit rect stays in the box.
function lineY(g: OverlayGeometry, lineIndex: number): number {
  return clamp(lineIndex * g.metrics.lineHeight, 0, Math.max(0, g.box[1] - 1));
}

// The index of the line holding text index `index`: the last span
// starting at or before it.
function lineIndexOf(spans: readonly LineSpan[], index: number): number {
  let found = 0;
  for (let i = 1; i < spans.length && (spans[i] as LineSpan).start <= index; i += 1) found = i;
  return found;
}

// The cursor overlay: a 1x1 rect at the cursor's measured position.
function cursorOverlay(g: OverlayGeometry, cursor: number): Elem {
  const i = lineIndexOf(g.spans, cursor);
  return translate(spanX(g, g.spans[i] as LineSpan, cursor), lineY(g, i), withColor(CURSOR_COLOR, rectangle(1, 1)));
}

// The selection overlay: one one-unit-tall rect per line the range
// touches, each spanning that line's selected measured range. A line is
// touched when the range intersects the text the line owns (its content
// plus a consumed hard break). An intersection with zero measured width
// (an empty line, or a break-only range) emits no rect.
function selectionOverlays(g: OverlayGeometry, start: number, end: number): Elem[] {
  const out: Elem[] = [];
  g.spans.forEach((span, i) => {
    const reach = g.spans[i + 1]?.start ?? span.end;
    if (!(start < reach && end > span.start)) return;
    const x0 = spanX(g, span, start);
    const x1 = spanX(g, span, end);
    if (x1 === x0) return;
    out.push(translate(x0, lineY(g, i), withColor(SELECTION_HIGHLIGHT, rectangle(x1 - x0, 1))));
  });
  return out;
}

// focus_by_path: a textarea is focused exactly when the context focus
// deep-equals its text path.
export function isFocused(focus: unknown, textPath: Path): boolean {
  return samePath(focus, textPath);
}

// The drawn body and its text box: highlight (when a selection is
// present), the text label, and the cursor (when focused). `box` is the
// label's measured [width, height] — the size the frame wraps and the
// overlays are clamped to.
function buildBody(props: TextareaProps): { readonly body: Elem; readonly box: Vec2 } {
  const t = props.text ?? "";
  const extra = props.state;
  const text = label(t);
  const box = bounds(text);
  const measured = props.overlayMetrics !== undefined;
  const g: OverlayGeometry = {
    text: t,
    spans: (measured ? newlineLayout : wholeTextLayout)(t),
    metrics: props.overlayMetrics ?? cellMetrics,
    box,
  };
  const nodes: Elem[] = [];
  const range = selectionRange(extra);
  if (range) nodes.push(...selectionOverlays(g, range[0], range[1]));
  nodes.push(text);
  if (isFocused(props.focus, props.textPath)) nodes.push(cursorOverlay(g, extra.cursor));
  return { body: nodes, box };
}

// The drawn content (see buildBody). Without overlayMetrics the overlay
// geometry is the cell measure, so glyph positions are character
// indices; multiline layout is then the backend's drawing concern.
export function textareaBody(props: TextareaProps): Elem {
  return buildBody(props).body;
}

// border_default: the bordered variant strokes the text box with border
// padding; the light variant fills the text box with no padding.
function textareaFrame(
  variant: TextareaVariant | undefined,
  body: Elem,
  bw: number,
  bh: number,
  padX: number,
  padY: number,
): Elem {
  return variant === "light"
    ? [withStyle("fill", withColor(LIGHT_FILL, rectangle(bw, bh))), body]
    : [withStyle("stroke", withColor(ambientColor("border"), rectangle(bw + 10, bh + 4))), translate(padX, padY, body)];
}

/** What every textarea handler closes over, written once per textarea. */
interface TextareaData {
  readonly text: string;
  readonly extra: TextareaExtra;
  readonly textPath: Path;
  readonly extraPath: Path;
  readonly focused: boolean;
  readonly profile: TextareaProfile;
  /** the frame padding between the view and the text box */
  readonly pad: Vec2;
  /** the caller's own props, present only when passed */
  readonly font?: unknown;
  readonly indexForPosition?: TextareaProps["indexForPosition"];
  readonly now?: number | undefined;
  readonly metrics?: TextareaProps["metrics"];
}

function metricsOf(given: TextareaData["metrics"], env: RefEnv): Metrics {
  if (given === undefined) return fixedMetrics;
  if ("measure" in given) return given;
  return { lineHeight: given.lineHeight, measure: (text) => env.measure(text)[0] };
}

function ctxOf(d: TextareaData, env: RefEnv): TextareaCtx {
  return {
    extra: d.extra,
    t: d.text,
    textPath: d.textPath,
    extraPath: d.extraPath,
    focused: d.focused,
    profile: d.profile,
    metrics: metricsOf(d.metrics, env),
    now: () => d.now ?? env.now(),
    u: (key, value): Intent => ["set", [...d.extraPath, ["keypath", key]], value],
    toTextPos: (pos): Vec2 => [pos[0] - d.pad[0], pos[1] - d.pad[1]],
    indexAt: (pos): number =>
      d.indexForPosition?.(d.font, d.text, pos[0], pos[1]) ??
      indexForPosition(env.measure, null, d.text, pos[0], pos[1]),
  };
}

/** One event's ref over the shared data. */
function textareaRef(
  event: string,
  handle: (c: TextareaCtx, args: readonly unknown[]) => unknown,
): RefDef<TextareaData> {
  return defref(`textarea/${event}`, (d: TextareaData, env) => (...args: readonly unknown[]) =>
    handle(ctxOf(d, env), args));
}

const REFS: Readonly<Record<string, RefDef<TextareaData>>> = {
  "mouse-down": textareaRef("mouse-down", onMouseDown),
  "mouse-move": textareaRef("mouse-move", onMouseMove),
  "mouse-up": textareaRef("mouse-up", onMouseUp),
  "key-press": textareaRef("key-press", (c, [key, mods]) => onKeyPress(c, key, mods)),
  "clipboard": textareaRef("clipboard", onClipboard),
};

/** The names textarea views carry, for makeApp's refs. */
export const textareaRefs: RefMap = Object.assign({}, ...Object.values(REFS).map((r) => r.refs));

const HANDLERS = Object.fromEntries(Object.keys(REFS).map((event) => [event, ref(`textarea/${event}`)]));

// The textarea component: the framed, handler-wrapped view.
export function textarea(props: TextareaProps): Elem {
  const padX = props.variant === "light" ? 0 : 5;
  const padY = props.variant === "light" ? 0 : 2;

  // the frame wraps the text box, not the overlays (tambor-8xq7)
  const { body, box: [bw, bh] } = buildBody(props);
  const frame = textareaFrame(props.variant, body, bw, bh, padX, padY);

  const { font, indexForPosition: index, now, metrics } = props;
  const data: TextareaData = {
    text: props.text ?? "",
    extra: props.state,
    textPath: props.textPath,
    extraPath: props.extraPath,
    focused: isFocused(props.focus, props.textPath),
    profile: props.profile ?? DEFAULT_TEXTAREA_PROFILE,
    pad: [padX, padY],
    ...(font != null && { font }),
    ...(index !== undefined && { indexForPosition: index }),
    ...(now !== undefined && { now }),
    ...(metrics !== undefined && { metrics }),
  };

  return onShared(data, HANDLERS, frame);
}
