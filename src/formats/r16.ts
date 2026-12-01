/**
 * Parser for Westwood `.R16` / `.R8` image archives (OpenD2K `src/formats`).
 *
 * Layout (little-endian), from `docs/formats.md` of the OpenD2K repo:
 *   Type 0  = empty entry: a SINGLE byte, no header follows, but it still
 *             occupies a frame index.
 *   Type 1  = frame, followed by its own palette block (if palettePtr != 0):
 *               u8 type, i32 w, i32 h, i32 xoff, i32 yoff,
 *               u32 imgPtr (runtime, IGNORE), u32 palettePtr (runtime flag),
 *               u8 bpp (8 or 16), u8 frameH, u8 frameW, u8 align
 *             then w*h pixels (u8 indices for 8bpp, u16 RGB555 for 16bpp)
 *             then, when palettePtr != 0, a 520-byte palette block:
 *               8-byte header + 256 × u16 RGB555.
 *   Type 2  = frame reusing the previous palette (8bpp), same header/pixels.
 *
 * IMPORTANT: `imgPtr` and `palettePtr` are runtime pointers from the original
 * executable's loader; here they are NOT file offsets. Pixel data always
 * follows the 29-byte header sequentially. Treating them as offsets (a previous
 * bug) fails on real files.
 *
 * Accepts a Uint8Array so it works in Node (Buffer is a Uint8Array) and in the
 * browser (ArrayBuffer view) without Node-only globals.
 */

export class R16ParseError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "R16ParseError";
  }
}

export interface R16Frame {
  type: number;
  w: number;
  h: number;
  xoff: number;
  yoff: number;
  imgptr: number;
  paletteptr: number;
  bpp: number;
  fh: number;
  fw: number;
  align: number;
  /** u8 indices (8bpp) or u16 RGB555 values (16bpp). */
  pixels: Uint8Array | Uint16Array;
  /** 256-entry RGB555 palette (8bpp frames only). */
  palette?: Uint16Array;
}

const HEADER_BYTES = 29; // 1 + 4*4 + 4*2 + 1*4
const PALETTE_BYTES = 520; // 8-byte header + 256 * u16

export function parseR16(buf: Uint8Array): R16Frame[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const frames: R16Frame[] = [];
  let o = 0;
  let lastPalette: Uint16Array | undefined;

  while (o < buf.length) {
    const type = dv.getUint8(o);
    o += 1;

    if (type === 0) {
      frames.push({
        type: 0, w: 0, h: 0, xoff: 0, yoff: 0, imgptr: 0, paletteptr: 0,
        bpp: 0, fh: 0, fw: 0, align: 0, pixels: new Uint8Array(0),
      });
      continue;
    }

    if (type !== 1 && type !== 2) {
      throw new R16ParseError(`Unknown frame type ${type} at offset ${o - 1}`);
    }
    if (o + (HEADER_BYTES - 1) > buf.length) throw new R16ParseError("Truncated header");

    const w = dv.getInt32(o, true); o += 4;
    const h = dv.getInt32(o, true); o += 4;
    const xoff = dv.getInt32(o, true); o += 4;
    const yoff = dv.getInt32(o, true); o += 4;
    const imgptr = dv.getUint32(o, true); o += 4;
    const paletteptr = dv.getUint32(o, true); o += 4;
    const bpp = dv.getUint8(o); o += 1;
    const fh = dv.getUint8(o); o += 1;
    const fw = dv.getUint8(o); o += 1;
    const align = dv.getUint8(o); o += 1;

    if (bpp !== 8 && bpp !== 16) {
      throw new R16ParseError(`Unsupported bpp ${bpp} (frame at ${o - HEADER_BYTES})`);
    }

    const pixelCount = w * h;
    let pixels: Uint8Array | Uint16Array;

    if (bpp === 16) {
      if (o + pixelCount * 2 > buf.length) throw new R16ParseError("Truncated pixels (16bpp)");
      const u16 = new Uint16Array(pixelCount);
      for (let i = 0; i < pixelCount; i++) {
        u16[i] = dv.getUint16(o, true);
        o += 2;
      }
      pixels = u16;
    } else {
      if (o + pixelCount > buf.length) throw new R16ParseError("Truncated pixels (8bpp)");
      pixels = buf.subarray(o, o + pixelCount);
      o += pixelCount;
    }

    let palette: Uint16Array | undefined;
    if (type === 1 && paletteptr !== 0) {
      if (o + PALETTE_BYTES > buf.length) throw new R16ParseError("Truncated palette block");
      o += 8; // skip the 8-byte palette header
      const pal = new Uint16Array(256);
      for (let i = 0; i < 256; i++) {
        pal[i] = dv.getUint16(o, true);
        o += 2;
      }
      palette = pal;
      lastPalette = pal;
    } else if (type === 2) {
      if (!lastPalette) throw new R16ParseError("Type 2 frame without a prior palette");
      palette = lastPalette;
    }

    frames.push({ type, w, h, xoff, yoff, imgptr, paletteptr, bpp, fh, fw, align, pixels, palette });
  }

  return frames;
}
