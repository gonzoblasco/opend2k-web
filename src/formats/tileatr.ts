/**
 * TILEATR{n}.BIN (OpenD2K bin/TILEATRn.BIN, 6400 bytes): 800 × u32 TileBitflags,
 * then 800 × u32 tooltips. Flags copied into every map cell at setup:
 *   0x2000 drive-on, 0x4000 walk-on, 0x8000 build-on, 0x10000 sand, terrain type << 29.
 *
 * Indexed by the raw .MAP tile word; community maps may set bits 12..15
 * (concrete/spice), so lookups mask to 0x0FFF.
 */
export const FLAG_DRIVE_ON = 0x2000;
export const FLAG_WALK_ON = 0x4000;
export const FLAG_BUILD_ON = 0x8000;
export const FLAG_SAND = 0x10000;

const TILE_ATR_ENTRIES = 800;

export class TileAtr {
  private flags: Uint32Array;
  readonly hash: number;

  constructor(flags: Uint32Array) {
    this.flags = flags;
    let h = 0;
    for (let i = 0; i < flags.length; i++) h = (Math.imul(h, 31) + (flags[i] | 0)) | 0;
    this.hash = h;
  }

  static parse(buf: Uint8Array): TileAtr {
    if (buf.byteLength < TILE_ATR_ENTRIES * 4) {
      throw new Error(`TILEATR: expected at least ${TILE_ATR_ENTRIES * 4} bytes, got ${buf.byteLength}`);
    }
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const flags = new Uint32Array(TILE_ATR_ENTRIES);
    for (let i = 0; i < TILE_ATR_ENTRIES; i++) flags[i] = dv.getUint32(i * 4, true);
    return new TileAtr(flags);
  }

  /** Static flags for a .MAP tile word (masked to the 12-bit tile index). */
  flagsFor(tile: number): number {
    const t = tile & 0x0fff;
    return t < TILE_ATR_ENTRIES ? this.flags[t] : 0;
  }

  /** A tile the engine treats as walkable ground (has any terrain flag). */
  isTerrain(tile: number): boolean {
    return (this.flagsFor(tile) & (FLAG_DRIVE_ON | FLAG_WALK_ON | FLAG_BUILD_ON | FLAG_SAND)) !== 0;
  }
}
