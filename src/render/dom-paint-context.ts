/**
 * Purpose: the paint half of the per-child reuse key (fix-reuse-paint-context
 *   §2), split out of dom-reuse.ts to hold the pretender file cap; zero
 *   behavior change.
 * Responsibilities: PaintContext (the inherited paint a subtree was built
 *   under), paintOf (the snapshot taken around a build), and samePaint (the
 *   splice gate).
 * Rationale: identity is necessary but not sufficient for reuse — a range
 *   spliced under a different ink, stroke, with-style mode or stroke width
 *   would repaint the previous frame's colour (tambor-6xf). The module
 *   imports nothing: the dom-reuse caller passes its ReuseCtx structurally,
 *   keeping the painter split acyclic.
 */

/** The inherited paint a subtree was built under: the reuse key's paint half. */
export interface PaintContext {
  style?: string | undefined;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
  ink?: string | undefined;
}

/** The inherited paint around a build, as the range will snapshot it. */
export function paintOf(ctx: {
  style?: string | undefined;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
  ink?: string | undefined;
}): PaintContext {
  return {
    style: ctx.style,
    stroke: ctx.stroke,
    strokeWidth: ctx.strokeWidth,
    ink: ctx.ink,
  };
}

/** Whether a snapshot matches the context a splice would run under: a mismatch is a miss. */
export function samePaint(
  range: PaintContext,
  current: { style?: string | undefined; stroke?: string | undefined; strokeWidth?: number | undefined; ink?: string | undefined },
): boolean {
  return (
    range.style === current.style &&
    range.stroke === current.stroke &&
    range.strokeWidth === current.strokeWidth &&
    range.ink === current.ink
  );
}
