// Purpose: encode an ImageBuffer as a PNG data URL, so the dom backend
//   can hand raw pixels to an <img>.
// Responsibilities: pngDataUrl — 8-bit RGBA, unfiltered scanlines in
//   stored (uncompressed) deflate blocks, with the chunk CRC and zlib
//   Adler checksums.
// Rationale: an <img> takes an encoded file, and the element seam
//   (domsim ElementLike) has no 2d context to paint into. PNG keeps alpha
//   exact and is synchronous; stored blocks keep the encoder small — the
//   URL never leaves memory, so compression would only cost time.

import type { ImageBuffer } from "../views/image-buffer.ts";

const SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const BLOCK = 0xffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** One PNG chunk: length, type, data, CRC over type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8)));
  return out;
}

function header(width: number, height: number): Uint8Array {
  const data = new Uint8Array(13);
  const view = new DataView(data.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  data.set([8, 6], 8); // bit depth 8, colour type RGBA
  return data;
}

// Each row prefixed by its filter byte (0: none).
function scanlines({ width, height, data }: ImageBuffer): Uint8Array {
  const stride = width * 4;
  const out = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++)
    out.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return out;
}

// A zlib stream of stored blocks.
function zlibStored(raw: Uint8Array): Uint8Array {
  const blocks = Math.ceil(raw.length / BLOCK);
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  const view = new DataView(out.buffer);
  out.set([0x78, 0x01]);
  let at = 2;
  for (let start = 0; start < raw.length; start += BLOCK) {
    const part = raw.subarray(start, start + BLOCK);
    out[at] = start + BLOCK >= raw.length ? 1 : 0; // final-block flag
    view.setUint16(at + 1, part.length, true);
    view.setUint16(at + 3, part.length ^ BLOCK, true);
    out.set(part, at + 5);
    at += 5 + part.length;
  }
  view.setUint32(at, adler32(raw));
  return out;
}

function base64(parts: readonly Uint8Array[]): string {
  // neither lib ES2022 nor the package build (types: []) declares btoa
  const host = globalThis as unknown as { btoa(binary: string): string };
  let binary = "";
  // chunked: one spread of the whole array overflows the argument limit
  for (const part of parts)
    for (let i = 0; i < part.length; i += 0x8000)
      binary += String.fromCharCode(...part.subarray(i, i + 0x8000));
  return host.btoa(binary);
}

// The buffer must have pixels: PNG has no zero-sized image.
export function pngDataUrl(image: ImageBuffer): string {
  const png = base64([
    SIGNATURE,
    chunk("IHDR", header(image.width, image.height)),
    chunk("IDAT", zlibStored(scanlines(image))),
    chunk("IEND", new Uint8Array(0)),
  ]);
  return `data:image/png;base64,${png}`;
}
