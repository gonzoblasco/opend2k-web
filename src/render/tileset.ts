import type { R16Frame } from "../formats/r16";
import type { TileAtr } from "../formats/tileatr";
import { FLAG_SAND } from "../formats/tileatr";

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
 * Build the tile atlas of a BLOX*.R16 tileset (40×20 grid of 32×32 tiles).
 *
 * `atr` (TILEATR) is used ONLY to decide what "outside map / overlay" tiles look
 * like: a tile whose frame is essentially black (0x0000 RGB555) and that the
 * engine does not treat as terrain is painted as the map's sand colour so it
 * blends with the ground instead of showing as a black hole. Terrain tiles are
 * always drawn exactly as stored — nothing is overpainted or guessed.
 *
 * Browser-only (uses OffscreenCanvas); never call from Node tests.
 */
export function buildTilesetAtlas(frames: R16Frame[], atr?: TileAtr): OffscreenCanvas {
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error("OffscreenCanvas not available (buildTilesetAtlas is browser-only)");
  }
  const canvas = new OffscreenCanvas(ATLAS_COLS * TILE, ATLAS_ROWS * TILE);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context failed");

  // A representative sand colour from the first terrain-sand tile we find.
  const sandRgb = atr ? findSandColour(frames, atr) : null;

  let index = 0;
  for (const f of frames) {
    if (f.type !== 1 || f.w !== TILE || f.h !== TILE) { index++; continue; }

    const rgba = new Uint8ClampedArray(f.w * f.h * 4);
    const src16 = f.bpp === 16 ? (f.pixels as Uint16Array) : null;

    if (src16) {
      let black = 0;
      for (let j = 0; j < src16.length; j++) if (src16[j] === 0) black++;
      const essentiallyBlack = black / src16.length > 0.98;
      // Only repaint when the engine says this tile is NOT terrain (overlay/border).
      const repaint = essentiallyBlack && sandRgb !== null && atr !== undefined && !atr.isTerrain(index);
      for (let j = 0; j < src16.length; j++) {
        let [r, g, b] = rgb555ToRgba(src16[j]);
        if (repaint && src16[j] === 0 && sandRgb) { r = sandRgb[0]; g = sandRgb[1]; b = sandRgb[2]; }
        const off = j * 4;
        rgba[off] = r; rgba[off + 1] = g; rgba[off + 2] = b; rgba[off + 3] = 255;
      }
    } else {
      const src = f.pixels as Uint8Array;
      const pal = f.palette;
      for (let j = 0; j < src.length; j++) {
        const off = j * 4;
        if (src[j] === 0 || !pal) { rgba[off + 3] = 0; continue; }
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

/** Median-ish colour of the first 100% opaque, all-sand tile's pixels. */
function findSandColour(frames: R16Frame[], atr: TileAtr): [number, number, number] | null {
  let best: [number, number, number] | null = null;
  for (let i = 0; i < frames.length && i < 800; i++) {
    const f = frames[i];
    if (f.type !== 1 || f.bpp !== 16 || f.w !== TILE || f.h !== TILE) continue;
    if ((atr.flagsFor(i) & FLAG_SAND) === 0) continue;
    const p = f.pixels as Uint16Array;
    let zero = 0;
    for (let j = 0; j < p.length; j++) if (p[j] === 0) zero++;
    if (zero > 0) continue; // need a fully opaque sand tile
    // average the first row
    let r = 0, g = 0, b = 0;
    for (let x = 0; x < TILE; x++) {
      const [rr, gg, bb] = rgb555ToRgba(p[x]);
      r += rr; g += gg; b += bb;
    }
    best = [Math.round(r / TILE), Math.round(g / TILE), Math.round(b / TILE)];
    break;
  }
  return best;
}
