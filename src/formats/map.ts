/**
 * Map file parser for OpenD2K .MAP format.
 *
 * The binary layout (little‑endian) is:
 *  - uint16 width
 *  - uint16 height
 *  - width * height entries, each entry consists of:
 *      - uint16 tileId
 *      - uint16 specialId
 *
 * The parser returns an object with the dimensions and two Uint16Array
 * buffers – one for tiles and one for specials – both in row‑major order.
 *
 * Errors are thrown as `MapParseError` with a helpful message indicating the
 * expected size versus the actual buffer size, or rejecting absurd dimensions.
 */

export class MapParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MapParseError";
  }
}

export interface ParsedMap {
  width: number;
  height: number;
  tiles: Uint16Array; // length = width * height
  specials: Uint16Array; // length = width * height
}

/**
 * Parse a .MAP file from an ArrayBuffer.
 * @param buffer The raw file data.
 * @throws {MapParseError} When the buffer is malformed.
 */
export interface ParseMapOptions {
  /** Tolerate trailing bytes after the grid (some community maps have them). */
  allowTrailingBytes?: boolean;
}

export function parseMap(buffer: ArrayBuffer, opts: ParseMapOptions = {}): ParsedMap {
  const dataView = new DataView(buffer);
  if (buffer.byteLength < 4) {
    throw new MapParseError(
      `Map file too small to contain header (expected at least 4 bytes, got ${buffer.byteLength})`
    );
  }

  const width = dataView.getUint16(0, true);
  const height = dataView.getUint16(2, true);

  if (width === 0 || height === 0) {
    throw new MapParseError(
      `Invalid map dimensions: width=${width}, height=${height} (both must be > 0)`
    );
  }

  const expectedSize = 4 + 4 * width * height; // 2 bytes tile + 2 bytes special per cell
  if (opts.allowTrailingBytes) {
    if (buffer.byteLength < expectedSize) {
      throw new MapParseError(
        `Map size mismatch: expected at least ${expectedSize} bytes (width=${width}, height=${height}), got ${buffer.byteLength}`,
      );
    }
  } else if (buffer.byteLength !== expectedSize) {
    throw new MapParseError(
      `Map size mismatch: expected ${expectedSize} bytes (width=${width}, height=${height}), got ${buffer.byteLength}`
    );
  }

  const tileArray = new Uint16Array(width * height);
  const specialArray = new Uint16Array(width * height);
  let offset = 4;
  for (let i = 0; i < width * height; i++) {
    tileArray[i] = dataView.getUint16(offset, true);
    specialArray[i] = dataView.getUint16(offset + 2, true);
    offset += 4;
  }

  return {
    width,
    height,
    tiles: tileArray,
    specials: specialArray,
  };
}


/** Concrete floor tiles used by `scenario.cpp` (kConcreteTiles), picked by (x+y)%3. */
export const CONCRETE_TILES = [651, 671, 691] as const;
const TILE_CONCRETE_FLAG = 0x1000;
const TILE_INDEX_MASK = 0x0fff;

export interface SplitLayers {
  /** Ground tile index (0..799) per cell, after applying concrete/spice rules. */
  ground: Uint16Array;
  /** Spice amount 1..2 per cell (0 = none). */
  spice: Uint8Array;
  /** Whether the cell is concrete. */
  concrete: Uint8Array;
}

/**
 * Decompose the raw .MAP tile words the way the engine builds its cell grid
 * (OpenD2K src/game/scenario.cpp:66-85):
 *   - bit 12 (0x1000) = concrete  -> the floor becomes CONCRETE_TILES[(x+y)%3]
 *   - bits 13..15 (when not concrete) = spice amount; 1 or 2 means thin spice
 *   - the ground tile is then the low 12 bits.
 * Spice 1/2 is ALSO reported from the `special` layer.
 */
export function splitLayers(map: ParsedMap): SplitLayers {
  const n = map.width * map.height;
  const ground = new Uint16Array(n);
  const spice = new Uint8Array(n);
  const concrete = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    let tile = map.tiles[i];
    const isConcrete = (tile & TILE_CONCRETE_FLAG) !== 0;
    if (isConcrete) {
      tile = CONCRETE_TILES[(x + y) % CONCRETE_TILES.length];
      concrete[i] = 1;
    } else {
      const amount = (tile >> 13) & 7;
      if (amount === 1 || amount === 2) spice[i] = 1;
    }
    const sp = map.specials[i];
    if (sp === 1 || sp === 2) spice[i] = sp;
    ground[i] = tile & TILE_INDEX_MASK;
  }
  return { ground, spice, concrete };
}
