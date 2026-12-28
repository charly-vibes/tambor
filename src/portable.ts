/**
 * Purpose: portable handlers — checking and carrying views: a view as
 *   JSON text and back.
 * Responsibilities: closures names every place where JSON would change a
 *   view (label measures excepted, the host lends them); toJson refuses
 *   such a view; fromJson lends the host's measures, freezes the nodes,
 *   refuses a node without a string type, an image over maxPixels and a
 *   ref or an effect outside the allow list, and runs the refs' data
 *   checks.
 * Rationale: openspec/specs/event-model/spec.md "Views can be checked and
 *   carried". A received view is untrusted: it can only name refs and
 *   effects, so names are what the allow list holds. Bottom layer, so
 *   make-app can check the views it derives.
 */

import { BUTTON_MEASURE, type LabelMeasure } from "./label.ts";
import { isRef, type Ref, type RefHost } from "./refs.ts";

/** The types the dispatcher applies itself (the lane builtin included). */
export function isBuiltin(type: unknown): boolean {
  switch (type) {
    case "set":
    case "update":
    case "delete":
    case "get":
    case "lane":
    case "clipboard-copy":
    case "clipboard-cut":
      return true;
    default:
      return false;
  }
}

/** The only names a received view may use. */
export interface AllowList {
  readonly refs: readonly string[];
  readonly effects: readonly string[];
}

/** What the receiving side brings to a view. */
export interface ViewHost {
  /** lent to every label and button of the view */
  readonly measure: LabelMeasure;
  /** the registry whose data checks run, usually app.refs */
  readonly refs?: RefHost | undefined;
  /** absent, any name passes: only for views from a trusted sender */
  readonly allow?: AllowList | undefined;
  /** the largest image or canvas-layer, width times height; 4096 * 4096 by default */
  readonly maxPixels?: number | undefined;
}

const MAX_PIXELS = 4096 * 4096;

type Fields = Record<string, unknown>;

/** A node's keys that hold nodes again. */
function isChildKey(key: string): boolean {
  return key === "drawable" || key === "drawables";
}

interface Check {
  readonly found: string[];
  /** keys from the root to the value being visited */
  readonly trail: (string | number)[];
  /** the objects on the trail, to stop at a cycle */
  readonly open: Set<object>;
}

function report(check: Check): void {
  const keys = check.trail.map((key) => String(key).replaceAll("~", "~0").replaceAll("/", "~1"));
  check.found.push(`/${keys.join("/")}`);
}

/** An object JSON gives back as it was: no class, no toJSON. */
function isPlain(value: object): boolean {
  if ("toJSON" in value) return false;
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/** A value JSON would change, whatever it holds. -0 passes: it equals the
 * 0 that arrives. */
function isLossy(value: unknown): boolean {
  switch (typeof value) {
    case "function":
    case "symbol":
    case "bigint":
      return true;
    case "number":
      return !Number.isFinite(value);
    case "object":
      return value !== null && !Array.isArray(value) && !isPlain(value);
    default:
      return false;
  }
}

/** `elem` says the value sits where a node goes. */
function visit(value: unknown, elem: boolean, check: Check): void {
  if (isLossy(value)) return report(check);
  if (value === null || typeof value !== "object") return;
  if (check.open.has(value)) return report(check);
  check.open.add(value);
  if (Array.isArray(value)) visitItems(value, elem, check);
  else visitFields(value as Fields, elem, check);
  check.open.delete(value);
}

function step(key: string | number, value: unknown, elem: boolean, check: Check): void {
  check.trail.push(key);
  visit(value, elem, check);
  check.trail.pop();
}

function visitItems(items: readonly unknown[], elem: boolean, check: Check): void {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    /** JSON turns undefined into null: the same nothing among nodes only */
    if (item === undefined && !elem) {
      check.trail.push(i);
      report(check);
      check.trail.pop();
    } else step(i, item, elem, check);
  }
}

function visitFields(fields: Fields, elem: boolean, check: Check): void {
  const lent = elem && fields["type"] === "label";
  for (const key of Object.keys(fields)) {
    const value = fields[key];
    if (lent && key === "measure" && typeof value === "function") continue;
    step(key, value, elem && isChildKey(key), check);
  }
  /** JSON drops symbol keys; a button's measure is lent again */
  for (const key of Object.getOwnPropertySymbols(fields)) {
    if (key === BUTTON_MEASURE || !Object.prototype.propertyIsEnumerable.call(fields, key)) continue;
    check.trail.push(String(key));
    report(check);
    check.trail.pop();
  }
}

/**
 * Every place in the view where JSON would not preserve the value —
 * closures first of all — as a path such as `/0/drawables/1/handler`.
 * Label measures are not listed.
 */
export function closures(view: unknown): string[] {
  const check: Check = { found: [], trail: [], open: new Set() };
  visit(view, true, check);
  return check.found;
}

export function assertPortable(view: unknown): void {
  const found = closures(view);
  if (found.length > 0) throw new Error(`view is not portable: JSON would change ${found.join(", ")}`);
}

/** The view as JSON text; a view JSON would change throws, naming where. */
export function toJson(view: unknown): string {
  assertPortable(view);
  return JSON.stringify(view ?? null);
}

function admitEffect(effect: unknown, allow: AllowList): void {
  const type: unknown = Array.isArray(effect) ? effect[0] : undefined;
  if (typeof type !== "string") throw new Error(`received view: not an effect: ${JSON.stringify(effect)}`);
  if (!allow.effects.includes(type)) throw new Error(`received view: effect not allowed: ${type}`);
}

function admitRef(value: Ref, host: ViewHost): void {
  if (host.allow !== undefined && !host.allow.refs.includes(value.ref)) {
    throw new Error(`received view: ref not allowed: ${value.ref}`);
  }
  const check = host.refs?.makers.get(value.ref)?.check;
  if (check !== undefined && !check(value.with)) {
    throw new Error(`received view: ref ${value.ref} refused its data`);
  }
}

/** The key under which a node holds its handler. */
const HANDLER_KEYS: Readonly<Record<string, string>> = {
  "button": "onClick",
  "bubble": "bubble",
  "handler": "handler",
  "wrap": "handler",
};

/** A handlers node names one ref per event type; each receives node.with. */
function admitHandlers(node: Fields, host: ViewHost): void {
  const handlers = node["handlers"];
  if (handlers === null || typeof handlers !== "object" || Array.isArray(handlers)) {
    throw new Error("received view: handlers is not a map of refs");
  }
  for (const entry of Object.values(handlers)) {
    if (!isRef(entry)) throw new Error("received view: a handlers entry is not a ref");
    admitRef({ ref: entry.ref, with: node["with"] }, host);
    Object.freeze(entry);
  }
  Object.freeze(handlers);
}

function isExtent(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** A backend allocates a buffer of this size. */
function admitSize(node: Fields, host: ViewHost): void {
  const { type, width, height } = node;
  const max = host.maxPixels ?? MAX_PIXELS;
  if (isExtent(width) && isExtent(height) && width * height <= max) return;
  throw new Error(
    `received view: ${String(type)} of ${String(width)} by ${String(height)} refused (finite, not negative, at most ${max} pixels)`,
  );
}

/** A node gets the host's measure; a constant handler list is effects. */
function admitNode(node: Fields, host: ViewHost): void {
  const type = node["type"] as string;
  if (type === "label") node["measure"] = host.measure;
  if (type === "image" || type === "canvas-layer") return admitSize(node, host);
  if (type === "handlers") return admitHandlers(node, host);
  if (type === "button") (node as { [BUTTON_MEASURE]?: LabelMeasure })[BUTTON_MEASURE] = host.measure;
  if (host.allow === undefined || !Object.hasOwn(HANDLER_KEYS, type)) return;
  const handler = node[HANDLER_KEYS[type]!];
  if (!Array.isArray(handler)) return;
  for (const effect of handler) admitEffect(effect, host.allow);
}

/** Admits parsed data bottom up and freezes it, as constructed nodes are. */
function receive(value: unknown, elem: boolean, host: ViewHost): void {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) receiveItems(value, elem, host);
  else receiveFields(value as Fields, elem, host);
  Object.freeze(value);
}

function receiveItems(items: readonly unknown[], elem: boolean, host: ViewHost): void {
  for (const item of items) receive(item, elem, host);
  if (host.allow === undefined) return;
  /** a builtin named anywhere counts: a ref's data may carry effects */
  if (isBuiltin(items[0])) admitEffect(items, host.allow);
  /** the top handler emits start-scroll's list as effects */
  if (items[0] === "start-scroll" && Array.isArray(items[1])) {
    for (const effect of items[1]) admitEffect(effect, host.allow);
  }
}

function receiveFields(fields: Fields, elem: boolean, host: ViewHost): void {
  /** every check below compares the type, so only a string may be one */
  if (elem && typeof fields["type"] !== "string") {
    throw new Error(`received view: node type is not a string: ${JSON.stringify(fields["type"])}`);
  }
  /** admitNode reads a handlers node's refs, together with its data */
  const later = elem && fields["type"] === "handlers" ? "handlers" : undefined;
  for (const key of Object.keys(fields)) {
    if (key !== later) receive(fields[key], elem && isChildKey(key), host);
  }
  if (isRef(fields)) admitRef(fields, host);
  if (elem) admitNode(fields, host);
}

/**
 * The view a toJson text describes, with the host's measures. With an
 * allow list, a ref or an effect the view itself carries outside it
 * throws, naming it. Effects are read from constant handler lists and
 * start-scroll lists, and builtins from any array; what an allowed ref
 * emits, and at which paths, is that ref's check to guard.
 */
export function fromJson(text: string, host: ViewHost): unknown {
  const view: unknown = JSON.parse(text);
  receive(view, true, host);
  return view;
}
