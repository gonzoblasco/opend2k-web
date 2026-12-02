import type { R16Frame } from "../formats/r16";

export const TILE = 32;
export const ATLAS_COLS = 40;
export const ATLAS_ROWS = 20;

/** Top-left pixel of tile `i` in the 40×20 atlas. */
export function tileRect(i: number): { x: number; y: number } {
  return { x: (i % ATLAS_COLS) * TILE, y: Math.floor(i / ATLAS_COLS) * TILE };
}

function rgb555ToRgba(v: number): [number, number, number] {
  const r = ((v >> 10) & 0x1f) << 3;
  const g = ((v >> 5) & 0x1f) << 3;
  const b = (v & 0x1f) << 3;
  return [r, g, b];
}

/**
 * Build the tile atlas of a BLOX*.R16 tileset on a 40×20 grid of 32×32 tiles
 * (1280×640). Browser-only: call it from the page, never in Node tests.
 */
export function buildTilesetAtlas(frames: R16Frame[]): OffscreenCanvas {
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error("OffscreenCanvas not available (buildTilesetAtlas is browser-only)");
  }
  const canvas = new OffscreenCanvas(ATLAS_COLS * TILE, ATLAS_ROWS * TILE);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context failed");

  let index = 0;
  for (const f of frames) {
    if (f.type === 0) { index++; continue; }
    if (f.type !== 1 || f.w !== TILE || f.h !== TILE) { index++; continue; }

    const rgba = new Uint8ClampedArray(f.w * f.h * 4);
    if (f.bpp === 16) {
      const src = f.pixels as Uint16Array;
      // M1 shim: tiles that are almost entirely transparent-black (0x0000) are
      // "outside map" / object-overlay tiles; the real engine composites them
      // with other layers. Paint them as sand so they don't read as holes.
      let black = 0;
      for (let j = 0; j < src.length; j++) if (src[j] === 0) black++;
      const mostlyBlack = black / src.length > 0.9;
      for (let j = 0; j < src.length; j++) {
        let [r, g, b] = rgb555ToRgba(src[j]);
        if (mostlyBlack) { r = 214; g = 173; b = 120; }
        const off = j * 4;
        rgba[off] = r; rgba[off + 1] = g; rgba[off + 2] = b; rgba[off + 3] = 255;
      }
    } else {
      const src = f.pixels as Uint8Array;
      const pal = f.palette;
      for (let j = 0; j < src.length; j++) {
        const off = j * 4;
        if (src[j] === 0 || !pal) {
          rgba[off + 3] = 0; // index 0 = transparent
          continue;
        }
        const [r, g, b] = rgb555ToRgba(pal[src[j]]);
        rgba[off] = r; rgba[off + 1] = g; rgba[off + 2] = b; rgba[off + 3] = 255;
      }
    }
    const { x, y } = tileRect(index);
    ctx.putImageData(new ImageData(rgba, f.w, f.h), x, y);
    index++;
  }
  return canvas;
}
