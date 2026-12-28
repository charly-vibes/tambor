/**
 * Purpose: the real-DOM painters of the pixel-defined leaves — image and
 *   checkbox — whose looks the canvas painters fix pixel by pixel.
 * Responsibilities: buildImage (the buffer, or the canvas checkerboard,
 *   as a PNG <img>, encoded once per content) and buildCheckbox (the 12
 *   by 12 box in the canvas colors with its check mark).
 * Rationale: canvas-painters is the reference: drawImage copies a buffer
 *   1:1 from the origin, so the <img> takes the buffer's own size; the
 *   checkbox is draw-only — pointer routing stays in the event router.
 *   The buffer's bytes are mutable, so identity alone cannot tell that a
 *   cached encoding is current: the encoded bytes are kept and compared,
 *   which is far cheaper than encoding again on every frame.
 */

import { checkerboard } from "./canvas-painters.ts";
import { atOrigin, type BuildCtx, type DomNode } from "./dom-painters.ts";
import { readsHost } from "./dom-reuse.ts";
import type { ElementLike } from "./domsim.ts";
import type { ImageBuffer } from "../views/image-buffer.ts";
import type { CanvasLayerNode } from "../views/transforms.ts";
import { pngDataUrl } from "./png.ts";

interface Encoded {
  readonly pixels: Uint8ClampedArray;
  readonly url: string;
}

/** Carve-out (pure memo): a PNG URL depends on the pixels alone, which are
 * compared on every hit; the entry dies with its image buffer. */
const encoded = new WeakMap<ImageBuffer, Encoded>();
/** Carve-out (pure memo): checkerboards depend on their size alone. */
const checkerboards = new Map<string, string>();

function sameBytes(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function dataUrl(image: ImageBuffer): string {
  const hit = encoded.get(image);
  if (hit !== undefined && sameBytes(hit.pixels, image.data)) return hit.url;
  const url = pngDataUrl(image);
  encoded.set(image, { pixels: image.data.slice(), url });
  return url;
}

function checkerboardUrl(width: number, height: number): string {
  const size = `${width}x${height}`;
  let url = checkerboards.get(size);
  if (url === undefined) {
    url = pngDataUrl(checkerboard(width, height));
    checkerboards.set(size, url);
  }
  return url;
}

export function buildImage(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  const el = ctx.make("img");
  atOrigin(el);
  const width = node.data?.width ?? node.width ?? 0;
  const height = node.data?.height ?? node.height ?? 0;
  el.attrs["width"] = width;
  el.attrs["height"] = height;
  // a scaled stage (cellScale) keeps hard pixel edges
  el.style["image-rendering"] = "pixelated";
  if (width > 0 && height > 0)
    el.attrs["src"] = node.data ? dataUrl(node.data) : checkerboardUrl(width, height);
  parent.appendChild(el);
}

/** A named layer is the image of the host's pixels. */
export function buildCanvasLayer(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  readsHost(ctx);
  const data = ctx.layers(node as unknown as CanvasLayerNode);
  buildImage(ctx, { type: "image", data }, parent);
}

function checkMark(ctx: BuildCtx): ElementLike {
  const svg = ctx.make("svg");
  atOrigin(svg);
  svg.attrs["width"] = 12;
  svg.attrs["height"] = 12;
  const path = ctx.make("path");
  path.attrs["d"] = "M 2 6 L 5 9 L 10 2";
  path.attrs["fill"] = "none";
  path.attrs["stroke"] = "rgb(255, 255, 255)";
  path.attrs["stroke-width"] = "1.5";
  svg.appendChild(path);
  return svg;
}

export function buildCheckbox(ctx: BuildCtx, node: DomNode, parent: ElementLike): void {
  const el = ctx.make("div");
  atOrigin(el);
  el.style["width"] = "12px";
  el.style["height"] = "12px";
  if (node.checked === true) {
    el.style["background"] = "rgb(51, 143, 252)";
    el.appendChild(checkMark(ctx));
  } else {
    el.style["border"] = "1px solid rgb(175, 175, 175)";
    el.style["border-radius"] = "2px";
    el.style["box-sizing"] = "border-box";
  }
  parent.appendChild(el);
}
