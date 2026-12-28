// Purpose: tambor's pure label primitives — the text of a numeric label
//   and the measure labels are built under.
// Responsibilities: render a number as its decimal string — the view
//   concern of spec row example.counter.label_shows_number (p_label);
//   the headless unit measure; publish one view derivation's measure to
//   the constructors it runs (withLabelMeasure) and restore the outer
//   one on exit.
// Rationale: specodelic corpus openspec/specs/example-counter/spec.md is the design
//   authority for the decimal string, view.model text_measure_injected
//   for the measure. A derivation takes its measure from its ViewContext,
//   but constructors deep inside a view have no context argument, so the
//   derivation holds it in a const cell (the ambient-theme idiom) for
//   exactly its own duration: nothing survives it, so apps and mounts
//   never see each other's measure. Bottom layer so the node
//   constructors and the render cache can both read it.

/** The measured [width, height] of a label's text. */
export type LabelMeasure = (text: string) => readonly [number, number];

/** Where a button node keeps the measure it was built under:
 * symbol-keyed, so the node's string keys stay the corpus' type, text and
 * onClick, and registered, so the node stays plain data (interop.model).
 * Here so the node constructor and the portability check share it. */
export const BUTTON_MEASURE: unique symbol = Symbol.for("tambor/button-measure");

/** Headless default measure: one cell per character, matching the text
 * backend's metrics (backend.render.text_backend_metrics). */
export const defaultMeasure: LabelMeasure = (text) => [text.length, 1];

/** Carve-out (dynamic scope, not state): set and restored within one
 * synchronous derivation by withLabelMeasure, so it is at its default
 * whenever no derivation is on the stack. */
const derivation: { measure: LabelMeasure } = { measure: defaultMeasure };

/** The measure of the derivation in progress, else the unit default. */
export function currentLabelMeasure(): LabelMeasure {
  return derivation.measure;
}

/** Runs a derivation with `measure` as the label measure. */
export function withLabelMeasure<T>(measure: LabelMeasure, derive: () => T): T {
  const outer = derivation.measure;
  derivation.measure = measure;
  try {
    return derive();
  } finally {
    derivation.measure = outer;
  }
}

/** The decimal string of num (spec: example.counter.label_shows_number).
 * Named `decimalString` — `label` is the view node constructor, one
 * `label` per concept on the public surface (consolidate-public-surface). */
export function decimalString(num: number): string {
  return num.toString(10);
}
