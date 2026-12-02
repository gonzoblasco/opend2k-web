/**
 * Builds RGBA sprite images from DATA.R16 frames (OpenD2K src/render/sprites.cpp).
 *
 * DATA.R16 frames are mostly 8bpp with a per-frame RGB555 palette. When decoding
 * a sprite:
 *   - pixel index 0        -> fully transparent
 *   - pixel index 1        -> shadow (drawn at ~50% black, alpha 255)
 *   - pixel index 240..255 -> the house colour: colours[house][p - 240]
 *   - anything else        -> the frame palette colour
 *
 * Browser-only (uses ImageData/OffscreenCanvas for caching); the pure decode
 * (frameToRgba) runs anywhere for tests.
 */
import type { R16Frame } from "../formats/r16";
import { type HouseRamp, HOUSE_INDEX_BASE } from "../formats/colours";

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>; // RGBA
}

function rgb555(v: number): [number, number, number] {
  return [((v >> 10) & 0x1f) << 3, ((v >> 5) & 0x1f) << 3, (v & 0x1f) << 3];
}

/**
 * Decode a single DATA.R16 frame to RGBA. `house` selects the house colour ramp
 * (0..7) or -1 for no recolour (house indices stay as the frame palette).
 */
export function frameToRgba(frame: R16Frame, house: number, ramps?: HouseRamp[]): RgbaImage {
  const w = frame.w;
  const h = frame.h;
  const data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  const ramp = ramps && house >= 0 && house < ramps.length ? ramps[house] : null;

  if (frame.bpp === 16) {
    const src = frame.pixels as Uint16Array;
    for (let i = 0; i < src.length; i++) {
      const [r, g, b] = rgb555(src[i]);
      const o = i * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
    }
    return { width: w, height: h, data };
  }

  const src = frame.pixels as Uint8Array;
  const pal = frame.palette;
  for (let i = 0; i < src.length; i++) {
    const p = src[i];
    const o = i * 4;
    if (p === 0 || !pal) { data[o + 3] = 0; continue; } // transparent
    if (p === 1) { // shadow
      data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 255;
      continue;
    }
    if (p >= HOUSE_INDEX_BASE && ramp) {
      const [r, g, b] = ramp[p - HOUSE_INDEX_BASE];
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
      continue;
    }
    const [r, g, b] = rgb555(pal[p]);
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
  }
  return { width: w, height: h, data };
}

/** Cache of rendered sprites keyed by (frame, house). */
export class SpriteAtlas {
  private cache = new Map<number, OffscreenCanvas>();
  constructor(
    private frames: R16Frame[],
    private ramps: HouseRamp[],
  ) {}

  /** An OffscreenCanvas of the frame drawn with the given house ramp (browser only). */
  sprite(frameIndex: number, house: number): OffscreenCanvas | null {
    if (frameIndex < 0 || frameIndex >= this.frames.length) return null;
    const f = this.frames[frameIndex];
    // Units/buildings are usually type 2 (palette reused from a previous frame).
    if ((f.type !== 1 && f.type !== 2) || f.w <= 0 || f.h <= 0) return null;
    const key = frameIndex * 16 + Math.max(0, Math.min(15, house + 1));
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (typeof OffscreenCanvas === "undefined") return null;
    const img = frameToRgba(f, house, this.ramps);
    const c = new OffscreenCanvas(img.width, img.height);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    this.cache.set(key, c);
    return c;
  }
}
