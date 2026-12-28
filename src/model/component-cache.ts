// Purpose: the render cache of the component model — a canonical
//   serialization of props maps as the cache key.
// Responsibilities: canonical (deterministic, cycle-safe serialization
//   with sorted object keys) and the bounded cache of renders, keyed by
//   component identity, then label measure, then canonical props.
// Rationale: openspec/specs/component-model/spec.md is the design authority; the
//   as self-reference serialises to the cycle placeholder, which is
//   constant for every props map. Split from component.ts so no file
//   carries the model and its caching (tambor-272).

import type { Component, ComponentCall } from "./component.ts";
import { currentLabelMeasure, defaultMeasure, type LabelMeasure } from "../label.ts";

// Scalar arm of canonical: a JSON-ish encoding for the scalar types,
// null for function values (unserializable → the whole subtree is), and
// undefined for object/symbol which continue to the object walk below.
function canonicalScalar(value: unknown): string | null | undefined {
  switch (typeof value) {
    case "number":
      // JSON writes NaN and the infinities as null, and -0 as 0
      return Object.is(value, -0) ? "-0" : String(value);
    case "string":
    case "boolean":
      return JSON.stringify(value);
    case "undefined":
      return "undefined";
    case "bigint":
      return `${value.toString()}n`;
    case "function":
    case "symbol":
      return null;
    case "object":
      return undefined;
  }
}

// These hold their content in slots Object.entries cannot see: every
// Map would serialize as {} and share one cached render.
function hidesContent(obj: object): boolean {
  return obj instanceof Map || obj instanceof Set || obj instanceof Date || obj instanceof RegExp ||
    obj instanceof WeakMap || obj instanceof WeakSet || obj instanceof Promise;
}

function canonical(value: unknown, seen: Set<object>): string | null {
  if (value === null) return "null";
  const scalar = canonicalScalar(value);
  if (scalar !== undefined) return scalar;
  const obj = value as object;
  if (hidesContent(obj)) return null;
  if (seen.has(obj)) return '"<cycle>"';
  seen.add(obj);
  const out = Array.isArray(obj)
    ? canonicalArray(obj as unknown[], seen)
    : canonicalObject(obj as Record<string, unknown>, seen);
  seen.delete(obj);
  return out;
}

function canonicalArray(obj: readonly unknown[], seen: Set<object>): string | null {
  const parts = obj.map((v) => canonical(v, seen));
  return parts.some((p) => p === null) ? null : `[${parts.join(",")}]`;
}

function canonicalObject(obj: Record<string, unknown>, seen: Set<object>): string | null {
  const entries = Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : 1));
  const parts: (string | null)[] = entries.map(([k, v]) => {
    const cv = canonical(v, seen);
    return cv === null ? null : `${JSON.stringify(k)}:${cv}`;
  });
  return parts.some((p) => p === null) ? null : `{${parts.join(",")}}`;
}

/**
 * Module-level on purpose (pure-memo carve-out): a render is a pure
 * function of the component and its props, so entries carry no per-app
 * meaning and may be shared by every app. Component identity is the key,
 * so same-named components never collide, a redefinition (a new object)
 * starts empty without touching any other component, and a dropped
 * component takes its renders with it. The label measure is part of the
 * identity because labels capture it (text_measure_injected): a render
 * built under one mount's font metrics is never served to another.
 */
const cache: { byComponent: WeakMap<Component, WeakMap<LabelMeasure, Map<string, unknown>>> } = {
  byComponent: new WeakMap(),
};

// Per-component insertion-order cap on retained props-key entries
// (tambor-4r7, the 54j.11 deferred eviction decision): apps whose props
// embed ever-changing values (timestamps, counters) used to grow the
// cache linearly (H6 hazard probe); a per-component Map preserves insertion
// order, so evict-oldest-on-full is the whole policy — deliberately
// FIFO, not LRU: the hazard regime is all-miss (FIFO ≡ LRU there), and
// bump-on-hit would allocate a Map entry per cache hit, turning the
// soak's allocation-free steady state into per-hit garbage (the 64 MB
// heap guard flipped on CI GC timing — the failure 4r7's first push
// hit). The cap sits far above the realistic long-session working set
// (the 54j.11 soak plateaus at 485 distinct states), so the bounded
// regime is unaffected and clearRenderCache remains
// the full reset path.
export const RENDER_CACHE_MAX_ENTRIES = 1024;

function insertBounded(byProps: Map<string, unknown>, key: string, value: unknown): void {
  if (byProps.size >= RENDER_CACHE_MAX_ENTRIES) {
    const oldest = byProps.keys().next();
    if (!oldest.done) byProps.delete(oldest.value);
  }
  byProps.set(key, value);
}

/** The props map of one component under the measure in scope. */
function entriesOf(component: Component): Map<string, unknown> {
  let byMeasure = cache.byComponent.get(component);
  if (byMeasure === undefined) {
    byMeasure = new WeakMap();
    cache.byComponent.set(component, byMeasure);
  }
  const measure = currentLabelMeasure();
  let byProps = byMeasure.get(measure);
  if (byProps === undefined) {
    byProps = new Map<string, unknown>();
    byMeasure.set(measure, byProps);
  }
  return byProps;
}

/**
 * Rendering resolves a call's body output, replacing nested component
 * calls with their rendered trees (recursive_components). An equal
 * props map yields a cached render keyed by component identity plus
 * props (render_cached).
 */
export function cachedRender(c: ComponentCall, resolve: () => unknown): unknown {
  // the as self-reference serialises to the cycle placeholder, which is
  // constant for every props map
  const key = canonical(c.props, new Set());
  if (key === null) return resolve();
  const byProps = entriesOf(c.component);
  const cached = byProps.get(key);
  if (cached !== undefined) return cached;
  const fresh = resolve();
  insertBounded(byProps, key, fresh);
  return fresh;
}

/**
 * Drops every component's renders, for ambient inputs that the props key
 * cannot see (the scheme flip of render/ambient-theme.ts). A WeakMap
 * cannot be emptied in place, so the cell takes a fresh one.
 */
export function clearRenderCache(): void {
  cache.byComponent = new WeakMap();
}

/**
 * Diagnostic introspection for the soak/profile meter (tambor-54j.11):
 * how many props keys one component retains under a measure. Outside the
 * public barrel.
 */
export function renderCacheSize(component: Component, measure: LabelMeasure = defaultMeasure): number {
  return cache.byComponent.get(component)?.get(measure)?.size ?? 0;
}
