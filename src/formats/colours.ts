/**
 * bin/COLOURS.BIN (OpenD2K src/formats/colour_ramp.cpp): 8 houses × 16 RGB555
 * shades, house-major, no header — exactly 256 bytes.
 *
 * Sprite palette indices 240..255 are the house's 16 shades: the engine replaces
 * index p with colours[house][p - 240] (sprites.cpp:371). Index 0 is transparent
 * and index 1 is the shadow mask.
 */
export const COLOURS_BIN_SIZE = 256;
export const COLOUR_ROWS = 8;
export const COLOUR_SHADES = 16;
export const HOUSE_INDEX_BASE = 240;

export type HouseRamp = ReadonlyArray<[number, number, number]>; // 16 × RGB 0..255

function rgb555ToRgb(v: number): [number, number, number] {
  return [((v >> 10) & 0x1f) << 3, ((v >> 5) & 0x1f) << 3, (v & 0x1f) << 3];
}

export function parseColours(buf: Uint8Array): HouseRamp[] {
  if (buf.byteLength !== COLOURS_BIN_SIZE) {
    throw new Error(`COLOURS.BIN: expected ${COLOURS_BIN_SIZE} bytes, got ${buf.byteLength}`);
  }
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const rows: HouseRamp[] = [];
  for (let h = 0; h < COLOUR_ROWS; h++) {
    const shades: [number, number, number][] = [];
    for (let s = 0; s < COLOUR_SHADES; s++) {
      shades.push(rgb555ToRgb(dv.getUint16((h * COLOUR_SHADES + s) * 2, true)));
    }
    rows.push(shades);
  }
  return rows;
}
