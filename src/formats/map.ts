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
export function parseMap(buffer: ArrayBuffer): ParsedMap {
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
  if (buffer.byteLength !== expectedSize) {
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

