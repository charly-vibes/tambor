// Purpose: the dom backend draws what the view tree describes, matched
//   against the canvas backend (tambor-kxsm.1-.4).
// Responsibilities: box radius and stroke width; rotate, scale and
//   scissor geometry (transform origin included); image pixels and their
//   encode-once rule; the checkbox.
// Rationale: openspec/specs/backend-render/spec.md: backends are
//   swappable, so the canvas raster is the oracle wherever it can be — the
//   DOM side reads geometry off the element styles and pixels off the
//   <img> source, as a browser would.

// @ts-expect-error node builtin (tsconfig types exclude node)
import { crc32, inflateSync } from "node:zlib";
import { afterEach, describe, expect, test, vi } from "vitest";
import { CanvasBackend } from "../src/render/canvas.ts";
import { DomBackend } from "../src/render/dom.ts";
import type { ElementLike } from "../src/render/domsim.ts";
import {
  IDENTITY,
  matApply,
  matRotate,
  matScale,
  matTranslate,
  type Mat,
} from "../src/render/image.ts";
import { ImageBuffer, type Rect } from "../src/views/image-buffer.ts";
import { intersect } from "../src/render/pixel-sink.ts";
import { image, rotate, scale, scissor, type AnyDraw } from "../src/views/transforms.ts";
import {
  checkbox,
  keyed,
  rectangle,
  roundedRectangle,
  translate,
  withColor,
  withStrokeWidth,
  withStyle,
  type Elem,
} from "../src/views/nodes.ts";
import type { Vec2 } from "../src/views/model.ts";

const RED = [1, 0, 0] as const;

// neither lib ES2022 nor the configured types declare atob and btoa
const host = globalThis as unknown as {
  atob(base64: string): string;
  btoa(binary: string): string;
};

// the backend-side wrappers nest inside view-model ones at draw time
const elem = (d: AnyDraw): Elem => d as Elem;

function domOf(view: AnyDraw): ElementLike {
  const backend = new DomBackend();
  backend.draw(view);
  return backend.root;
}

function all(el: ElementLike, match: (e: ElementLike) => boolean): ElementLike[] {
  return [...(match(el) ? [el] : []), ...el.children.flatMap((c) => all(c, match))];
}

function one(root: ElementLike, match: (e: ElementLike) => boolean): ElementLike {
  const found = all(root, match);
  expect(found).toHaveLength(1);
  return found[0]!;
}

const sized = (width: number, height: number) => (e: ElementLike): boolean =>
  e.style["width"] === `${width}px` && e.style["height"] === `${height}px`;

describe("box radius and stroke width (kxsm.1)", () => {
  test("a rounded rectangle of radius 4 has a 4px border radius", () => {
    const box = one(domOf(roundedRectangle(20, 10, 4)), sized(20, 10));
    expect(box.style["border-radius"]).toBe("4px");
  });

  test("a stroked box takes the stroke width and keeps its size", () => {
    const view = withStyle("stroke", withStrokeWidth(3, rectangle(20, 10)));
    const box = one(domOf(view), sized(20, 10));
    expect(box.style["border"]).toMatch(/^3px solid /);
    expect(box.style["box-sizing"]).toBe("border-box");
  });

  test("the stroke width stays 1px by default", () => {
    const box = one(domOf(withStyle("stroke", rectangle(20, 10))), sized(20, 10));
    expect(box.style["border"]).toMatch(/^1px solid /);
  });

  test("a stroked color wrapper takes the stroke width", () => {
    const view = withStyle("stroke", withStrokeWidth(3, withColor(RED, rectangle(20, 10))));
    const inked = all(domOf(view), (e) => e.style["border"]?.includes("rgba(255, 0, 0, 1)") === true);
    expect(inked.map((e) => e.style["border"]!.split(" ")[0])).toEqual(["3px"]);
  });
});

/** The points' bounding box under m (trigonometric dust rounded away). */
function boundsAt(m: Mat, points: readonly Vec2[]): Rect {
  const moved = points.map(([x, y]) => matApply(m, x, y));
  const xs = moved.map((p) => Math.round(p[0] * 1e6) / 1e6);
  const ys = moved.map((p) => Math.round(p[1] * 1e6) / 1e6);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const px = (value: string | undefined): number => parseFloat(value ?? "0");

function transformOf(el: ElementLike, m: Mat): Mat {
  const css = el.style["transform"];
  if (css === undefined) return m;
  // CSS defaults to the box centre; the canvas turns about the current origin
  expect(el.style["transform-origin"]).toBe("0px 0px");
  const turn = /^rotate\((.+)rad\)$/.exec(css);
  if (turn !== null) return matRotate(m, Number(turn[1]));
  const stretch = /^scale\((.+), (.+)\)$/.exec(css)!;
  return matScale(m, Number(stretch[1]), Number(stretch[2]));
}

function clipOf(el: ElementLike, m: Mat, clip: Rect | null): Rect | null {
  const css = el.style["clip-path"];
  if (css === undefined) return clip;
  const points = /^polygon\((.+)\)$/.exec(css)![1]!.split(", ").map((pair): Vec2 => {
    const [x, y] = pair.split(" ");
    return [px(x), px(y)];
  });
  const next = boundsAt(m, points);
  return clip === null ? next : intersect(clip, next);
}

// What shows of a w×h box under m, inside the clip.
function visibleBox(m: Mat, w: number, h: number, clip: Rect | null): Rect | null {
  const box = boundsAt(m, [[0, 0], [w, 0], [w, h], [0, h]]);
  return clip === null ? box : intersect(box, clip);
}

/**
 * Where a browser puts the w×h box: offsets, then the transform about the
 * element's origin, clipped by every clip-path on the way down.
 */
function placed(el: ElementLike, w: number, h: number, m: Mat = IDENTITY, clip: Rect | null = null): Rect | null {
  const here = transformOf(el, matTranslate(m, px(el.style["left"]), px(el.style["top"])));
  const clipped = clipOf(el, here, clip);
  if (sized(w, h)(el) && el.children.length === 0) return visibleBox(here, w, h, clipped);
  for (const child of el.children) {
    const found = placed(child, w, h, here, clipped);
    if (found !== null) return found;
  }
  return null;
}

function canvasPixels(view: AnyDraw, size: Vec2): ImageBuffer {
  const backend = new CanvasBackend({ containerSize: size, dpr: 1 });
  backend.draw(view);
  return backend.image;
}

describe("rotate, scale and scissor (kxsm.2)", () => {
  const cases: [string, AnyDraw, number, number][] = [
    ["rotate turns about the current origin", translate(30, 30, elem(rotate(Math.PI / 2, rectangle(10, 4)))), 10, 4],
    ["scale stretches from the current origin", translate(20, 10, elem(scale(2, 3, rectangle(5, 5)))), 5, 5],
    ["scissor clips without moving the content", translate(10, 10, elem(scissor(2, 3, 5, 4, rectangle(20, 20)))), 20, 20],
    ["scissor inside scale clips in the scaled space", scale(2, 2, scissor(1, 1, 3, 3, rectangle(20, 20))), 20, 20],
  ];

  test.each(cases)("%s", (_name, view, w, h) => {
    expect(placed(domOf(view), w, h)).toEqual(canvasPixels(view, [100, 100]).inkBounds());
  });

  test("a color around a transform paints the transformed shape", () => {
    const view = withColor(RED, elem(scale(2, 2, rectangle(5, 5))));
    const root = domOf(view);
    const painted = one(root, (e) => e.style["background"] !== undefined);
    expect(painted.style["background"]).toBe("rgba(255, 0, 0, 1)");
    expect(placed(root, 5, 5)).toEqual(canvasPixels(view, [100, 100]).inkBounds());
    expect(sized(5, 5)(painted)).toBe(true);
  });

  test("a keyed wrapper that moves in its list is not offset by its factors", () => {
    const kept = elem(scale(2, 3, rectangle(5, 5)));
    const live = new DomBackend();
    const draw = (...rows: AnyDraw[]): void => {
      live.frameHint = { changes: { kind: "known", paths: [] }, overlayNull: true, lane: [0, 0], scheme: "light" };
      live.draw(rows);
    };
    draw(keyed("kept", kept));
    draw(keyed("new", rectangle(7, 7)), keyed("kept", kept));
    expect(placed(live.root, 5, 5)).toEqual({ x: 0, y: 0, width: 10, height: 15 });
  });
});

// The RGBA pixels of the one <img> drawn, read from its PNG source.
function decoded(root: ElementLike): ImageBuffer {
  const src = String(one(root, (e) => e.tagName === "img").attrs["src"]);
  expect(src).toMatch(/^data:image\/png;base64,/);
  const png = Uint8Array.from(host.atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  const view = new DataView(png.buffer);
  const out = new ImageBuffer(view.getUint32(16), view.getUint32(20));
  const idat: Uint8Array[] = [];
  for (let at = 8; at < png.length; at += view.getUint32(at) + 12) {
    const end = at + 8 + view.getUint32(at);
    // a browser rejects a bad chunk checksum
    expect(view.getUint32(end)).toBe(crc32(png.subarray(at + 4, end)));
    if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === "IDAT") idat.push(png.subarray(at + 8, end));
  }
  const rows: Uint8Array = inflateSync(Uint8Array.from(idat.flatMap((part) => [...part])));
  const stride = out.width * 4;
  for (let y = 0; y < out.height; y++)
    out.data.set(rows.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
  return out;
}

// larger than one 64 KiB deflate block
function gradient(): ImageBuffer {
  const buf = new ImageBuffer(200, 100);
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 200; x++) buf.set(x, y, [x, y, (x + y) % 256, 255]);
  return buf;
}

describe("image pixels (kxsm.3)", () => {
  afterEach(() => vi.restoreAllMocks());

  test("an image with data shows those pixels", () => {
    const view = image(200, 100, gradient());
    const shown = decoded(domOf(view));
    expect([shown.width, shown.height]).toEqual([200, 100]);
    expect(shown.data).toEqual(canvasPixels(view, [200, 100]).data);
  });

  test("an image without data shows the canvas checkerboard", () => {
    const view = image(7, 5);
    const shown = decoded(domOf(view));
    expect([shown.width, shown.height]).toEqual([7, 5]);
    expect(shown.data).toEqual(canvasPixels(view, [7, 5]).data);
  });

  test("unchanged data is not encoded again, changed data is", () => {
    const data = gradient();
    const encode = vi.spyOn(host, "btoa");
    const backend = new DomBackend();
    backend.draw(image(200, 100, data));
    backend.draw(image(200, 100, data));
    expect(encode).toHaveBeenCalledTimes(1);
    data.set(0, 0, [9, 9, 9, 255]);
    backend.draw(image(200, 100, data));
    expect(encode).toHaveBeenCalledTimes(2);
    expect([...decoded(backend.root).data.subarray(0, 4)]).toEqual([9, 9, 9, 255]);
  });
});

function canvasColor(view: AnyDraw, x: number, y: number): string {
  const { data, width } = canvasPixels(view, [12, 12]);
  const i = (y * width + x) * 4;
  return `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`;
}

describe("checkbox (kxsm.4)", () => {
  test("unchecked is a 12 by 12 gray outline", () => {
    const view = checkbox(false);
    const box = one(domOf(view), sized(12, 12));
    expect(box.style["border"]).toBe(`1px solid ${canvasColor(view, 6, 0)}`);
    expect(box.style["box-sizing"]).toBe("border-box");
    expect(box.style["border-radius"]).toBe("2px");
    expect(box.style["background"]).toBeUndefined();
    expect(box.children).toHaveLength(0);
  });

  test("checked is a 12 by 12 blue box with the white check", () => {
    const view = checkbox(true);
    const box = one(domOf(view), sized(12, 12));
    expect(box.style["background"]).toBe(canvasColor(view, 0, 0));
    const mark = one(box, (e) => e.tagName === "path");
    expect(mark.attrs["d"]).toBe("M 2 6 L 5 9 L 10 2");
    expect(mark.attrs["stroke"]).toBe(canvasColor(view, 5, 9));
    expect(mark.attrs["fill"]).toBe("none");
  });
});
