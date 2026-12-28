// Purpose: the RGBA pixel buffer an image view node carries and the canvas
//   backend rasterizes into.
// Responsibilities: ImageBuffer (RGBA bytes, set, clear, ink bounds) and the
//   Rect that describes a region of it.
// Rationale: views/transforms.ts builds image nodes, so the buffer type lives
//   in the view layer; render/ reads it downward.

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** An RGBA image buffer, row-major, 4 bytes per pixel. */
export class ImageBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = Math.max(0, Math.round(width));
    this.height = Math.max(0, Math.round(height));
    this.data = new Uint8ClampedArray(this.width * this.height * 4);
  }

  clear(): void {
    this.data.fill(0);
  }

  set(x: number, y: number, rgba: readonly [number, number, number, number]): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    this.data[i] = rgba[0];
    this.data[i + 1] = rgba[1];
    this.data[i + 2] = rgba[2];
    this.data[i + 3] = rgba[3];
  }

  /** The bounding box of every pixel with alpha > 0, or null when blank. */
  inkBounds(): Rect | null {
    let minX = this.width;
    let minY = this.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if ((this.data[(y * this.width + x) * 4 + 3] ?? 0) > 0) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < 0) return null;
    return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }
}
