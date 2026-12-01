import { expect, test, describe } from "vitest";
import { readFileSync } from "node:fs";
import { parseR16, R16ParseError } from "../src/formats/r16";
import { tileRect, ATLAS_COLS, ATLAS_ROWS, TILE } from "../src/render/tileset";

/** Build a type-0 (empty) single-byte entry. */
function emptyType0(): Buffer {
  return Buffer.from([0]);
}

/** Build a type-1 16bpp frame with w×h pixels and a 2-entry dummy payload. */
function type1_16bpp(w: number, h: number, fill: number): Buffer {
  const hdr = Buffer.alloc(29);
  let o = 0;
  hdr.writeUInt8(1, o++);
  hdr.writeInt32LE(w, o); o += 4;
  hdr.writeInt32LE(h, o); o += 4;
  hdr.writeInt32LE(0, o); o += 4;
  hdr.writeInt32LE(0, o); o += 4;
  hdr.writeUInt32LE(123, o); o += 4; // imgptr: must be ignored
  hdr.writeUInt32LE(0, o); o += 4;   // paletteptr 0 -> no palette block
  hdr.writeUInt8(16, o++);
  hdr.writeUInt8(h, o++);
  hdr.writeUInt8(w, o++);
  hdr.writeUInt8(0, o++);
  const px = Buffer.alloc(w * h * 2);
  for (let i = 0; i < w * h; i++) px.writeUInt16LE(fill, i * 2);
  return Buffer.concat([hdr, px]);
}

/** Build a type-1 8bpp frame, then a type-2 frame reusing its palette. */
function type1ThenType2palette(): Buffer {
  const w = 2, h = 2;
  const hdr = Buffer.alloc(29);
  let o = 0;
  hdr.writeUInt8(1, o++);
  hdr.writeInt32LE(w, o); o += 4;
  hdr.writeInt32LE(h, o); o += 4;
  hdr.writeInt32LE(0, o); o += 4;
  hdr.writeInt32LE(0, o); o += 4;
  hdr.writeUInt32LE(0, o); o += 4;   // imgptr ignore
  hdr.writeUInt32LE(77, o); o += 4;  // paletteptr != 0 -> palette block follows
  hdr.writeUInt8(8, o++);
  hdr.writeUInt8(h, o++);
  hdr.writeUInt8(w, o++);
  hdr.writeUInt8(0, o++);
  const px = Buffer.from([0, 1, 2, 3]); // indices
  const pal = Buffer.alloc(520);
  // first entry 0x7C00 (red), rest zero
  pal.writeUInt16LE(0x7c00, 8);
  const frame1 = Buffer.concat([hdr, px, pal]);

  // type 2 header: same dims, no palette block, pixels follow
  const hdr2 = Buffer.alloc(29);
  o = 0;
  hdr2.writeUInt8(2, o++);
  hdr2.writeInt32LE(w, o); o += 4;
  hdr2.writeInt32LE(h, o); o += 4;
  hdr2.writeInt32LE(0, o); o += 4;
  hdr2.writeInt32LE(0, o); o += 4;
  hdr2.writeUInt32LE(0, o); o += 4;
  hdr2.writeUInt32LE(0, o); o += 4;
  hdr2.writeUInt8(8, o++);
  hdr2.writeUInt8(h, o++);
  hdr2.writeUInt8(w, o++);
  hdr2.writeUInt8(0, o++);
  const frame2 = Buffer.concat([hdr2, px]);
  return Buffer.concat([frame1, frame2]);
}

describe("R16 synthetic", () => {
  test("type 0 empty entry occupies an index", () => {
    const fs = parseR16(emptyType0());
    expect(fs).toHaveLength(1);
    expect(fs[0].type).toBe(0);
  });

  test("type 1 16bpp ignores imgPtr and reads pixels sequentially", () => {
    const fs = parseR16(type1_16bpp(2, 2, 0x7fff));
    expect(fs).toHaveLength(1);
    expect(fs[0].bpp).toBe(16);
    expect((fs[0].pixels as Uint16Array)[0]).toBe(0x7fff);
  });

  test("type 2 reuses the previous palette", () => {
    const fs = parseR16(type1ThenType2palette());
    expect(fs).toHaveLength(2);
    expect(fs[0].palette?.[0]).toBe(0x7c00);
    expect(fs[1].type).toBe(2);
    expect(fs[1].palette?.[0]).toBe(0x7c00);
  });

  test("truncated frame throws R16ParseError", () => {
    expect(() => parseR16(Buffer.from([1, 32, 0, 0]))).toThrow(R16ParseError);
  });
});

describe("R16 real BLOXTREE.R16", () => {
  const data = process.env.OPEND2K_DATA;
  test.skipIf(!data)("parses all 32x32 tiles", () => {
    const buf = readFileSync(`${data}/BLOXTREE.R16`);
    const frames = parseR16(buf);
    const tiles = frames.filter((f) => f.type === 1 && f.w === 32 && f.h === 32 && f.bpp === 16);
    // Fully opaque = no pixel equals the 16bpp transparent value (0).
    const opaque = tiles.filter((t) => {
      const p = t.pixels as Uint16Array;
      for (let i = 0; i < p.length; i++) if (p[i] === 0) return false;
      return true;
    });
    console.log(`tiles=${tiles.length} opaque=${opaque.length} frames=${frames.length}`);
    expect(tiles.length).toBe(800);
    expect(opaque.length).toBe(791);
    expect(ATLAS_COLS * TILE).toBe(1280);
    expect(ATLAS_ROWS * TILE).toBe(640);
    expect(tileRect(41)).toEqual({ x: 32, y: 32 });
  });
});
