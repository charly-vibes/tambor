// Purpose: the canvas backend's painting surface — a Canvas2D-like Painter
//   that rasterizes drawing primitives into an ImageBuffer
//   (views/image-buffer.ts) deterministically.
// Responsibilities: colors, 2D affine matrices
//   (translate/rotate/scale/apply), and
//   a Painter exposing the 2d-context surface the draw traversal uses:
//   save/restore (the transform/clip/style stack), fill/stroke style
//   and width, scissor clipping, fillRect/strokeRect, path building
//   with fill/stroke, arc sampling, fillText and drawImage.
// Rationale: openspec/specs/backend-render/spec.md is the design authority.
//   draw_deterministic needs two draws to produce identical pixels, so
//   every rasterization step is a pure function of its inputs: pixels
//   are overwritten (no blending), rects fill half-open (the same
//   [x, x+w) convention as hit_half_open), text paints a pattern
//   derived from the character code. transform_stack_balanced is
//   observable as the Painter's save-stack depth. The half-open pixel
//   convention keeps a 100-wide rect's ink inside 0..99, which is what
//   the safe-area predicate measures. No behavior beyond the corpus.

// A color is 0..1 components, RGB or RGBA.
export type Color = readonly number[];

export function toRGBA(color: Color): readonly [number, number, number, number] {
  const r = Math.round((color[0] ?? 0) * 255);
  const g = Math.round((color[1] ?? 0) * 255);
  const b = Math.round((color[2] ?? 0) * 255);
  const a = Math.round((color[3] ?? 1) * 255);
  return [r, g, b, a];
}

import {
  IDENTITY,
  matApply,
  matRotate,
  matScale,
  matTranslate,
  type Mat,
} from "./matrix.ts";

export {
  IDENTITY,
  matApply,
  matRotate,
  matScale,
  matTranslate,
  type Mat,
};

export { Painter } from "./painter.ts";

