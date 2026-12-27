// Purpose: the real-DOM painters of the transform and clip wrappers —
//   rotate, scale and scissor.
// Responsibilities: buildRotate/buildScale/buildScissor (the registry
//   entries dom.ts wires): one at-origin box per wrapper carrying the CSS
//   transform or clip, with the wrapper's drawables built inside it.
// Rationale: the canvas painter rotates and scales about the current
//   origin and clips in the current transform's space without moving the
//   content. A box at the containing origin with transform-origin 0 0
//   reproduces the first; a clip-path polygon, measured from that same
//   box, the second — clip-path rather than an overflow box so the
//   children keep their coordinates. Imports the builder contract from
//   dom-painters (never the reverse), so the dependency stays acyclic.

import type { ElementLike } from "./domsim.ts";
import { atOrigin, buildInto, type BuildCtx, type DomNode } from "./dom-painters.ts";

function wrap(
  ctx: BuildCtx,
  node: DomNode,
  parent: ElementLike,
  css: Readonly<Record<string, string>>,
): void {
  const el = ctx.make("div");
  atOrigin(el);
  Object.assign(el.style, css);
  buildInto(ctx, node, el);
  parent.appendChild(el);
}

export function buildRotate(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  wrap(ctx, node, parent, {
    "transform-origin": "0px 0px",
    "transform": `rotate(${node.theta ?? 0}rad)`,
  });
}

export function buildScale(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  wrap(ctx, node, parent, {
    "transform-origin": "0px 0px",
    "transform": `scale(${node.x ?? 1}, ${node.y ?? 1})`,
  });
}

export function buildScissor(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  const x = node.x ?? 0;
  const y = node.y ?? 0;
  const right = x + (node.width ?? 0);
  const bottom = y + (node.height ?? 0);
  wrap(ctx, node, parent, {
    "clip-path": `polygon(${x}px ${y}px, ${right}px ${y}px, ${right}px ${bottom}px, ${x}px ${bottom}px)`,
  });
}
