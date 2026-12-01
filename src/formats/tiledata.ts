/**
 * TILEDATA.BIN (OpenD2K docs/formats.md): 1000 entries of
 *   u16 index, u8 side, u8 type   (little-endian, 4 bytes each, 4000 bytes total).
 * `type`: 0 = unit, 128 = building, 1 = misc object, 2 = explosion, 255 = nothing.
 *
 * Map "special" cell values resolve to entities:
 *   - 0            -> nothing
 *   - < 0x1000     -> index into this table (e.g. 20/23/45 -> unit group 22)
 *   - 0x8000 bit   -> misc   (explicit encoding)
 *   - 0x4000 bit   -> unit:   side = (v>>6)&7,  type = v&63
 *   - 0x2000 bit   -> building: side = (v>>7)&7, type = v&127
 */

export interface TileDataEntry {
  index: number;
  side: number;
  type: number;
}

export type EntityKind = "unit" | "building" | "misc";

export interface Entity {
  kind: EntityKind;
  side: number;
  /** Unit/building/misc group id (TILEDATA `index`, or the decoded low bits). */
  type: number;
  /** Grid cell (set by buildEntities). */
  tx: number;
  ty: number;
}

function kindFromType(t: number): EntityKind {
  if (t === 0) return "unit";
  if (t === 128) return "building";
  return "misc";
}

export function parseTiledata(buf: Uint8Array): TileDataEntry[] {
  if (buf.byteLength !== 4000) {
    throw new Error(`TILEDATA.BIN: expected 4000 bytes, got ${buf.byteLength}`);
  }
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: TileDataEntry[] = new Array(1000);
  for (let i = 0; i < 1000; i++) {
    const o = i * 4;
    out[i] = { index: dv.getUint16(o, true), side: dv.getUint8(o + 2), type: dv.getUint8(o + 3) };
  }
  return out;
}

/** Resolve a map `special` value to an entity kind/side/type, or null (spice/nothing). */
export function resolveSpecial(
  v: number,
  table: TileDataEntry[],
): { kind: EntityKind; side: number; type: number } | null {
  if (v === 0) return null;

  if (v < 0x1000) {
    const e = table[v];
    if (!e || e.type === 255) return null; // spice / nothing
    return { kind: kindFromType(e.type), side: e.side, type: e.index };
  }
  if (v & 0x8000) return { kind: "misc", side: 0, type: v & 0x3fff };
  if (v & 0x4000) return { kind: "unit", side: (v >> 6) & 7, type: v & 63 };
  if (v & 0x2000) return { kind: "building", side: (v >> 7) & 7, type: v & 127 };
  return null;
}
