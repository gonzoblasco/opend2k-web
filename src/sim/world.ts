import { Random } from "./random";
import { sha256Hex } from "./hash";

/** 16.16 fixed-point: one whole pixel == 0x10000. */
export const FIX = 0x10000;

export interface Unit {
  side: number;
  /** Unit/building group id (TILEDATA index). */
  type: number;
  /** Position in 16.16 fixed-point pixels. */
  x: number;
  y: number;
}

const MAGIC = [0x44, 0x32, 0x4b, 0x57]; // "D2KW"
const VERSION = 1;

/**
 * Minimal deterministic world: tick counter, RNG, and entities at 16.16 pixel
 * positions. Nothing in the advance path uses floating point or wall-clock time.
 */
export class World {
  tick = 0;
  readonly rng: Random;
  readonly units: Unit[] = [];

  constructor(public readonly seed = 1) {
    this.rng = new Random(seed);
  }

  /** Place an entity at the centre of cell (cx, cy); tile is 32 px. */
  addAtCell(side: number, type: number, cx: number, cy: number): void {
    this.units.push({
      side,
      type,
      x: (cx * 32 + 16) * FIX,
      y: (cy * 32 + 16) * FIX,
    });
  }

  advance(): void {
    this.tick++;
  }

  /** Canonical serialisation: header + entities in creation (index) order. */
  toBuffer(): Uint8Array {
    const n = this.units.length;
    const buf = new ArrayBuffer(20 + n * 16);
    const dv = new DataView(buf);
    let o = 0;
    for (const b of MAGIC) dv.setUint8(o++, b);
    dv.setUint32(o, VERSION, true); o += 4;
    dv.setUint32(o, this.tick >>> 0, true); o += 4;
    dv.setUint32(o, this.seed >>> 0, true); o += 4;
    dv.setUint32(o, n >>> 0, true); o += 4;
    for (const u of this.units) {
      dv.setUint32(o, u.side >>> 0, true); o += 4;
      dv.setUint32(o, u.type >>> 0, true); o += 4;
      dv.setInt32(o, u.x | 0, true); o += 4;
      dv.setInt32(o, u.y | 0, true); o += 4;
    }
    return new Uint8Array(buf);
  }

  async stateHash(): Promise<string> {
    return sha256Hex(this.toBuffer());
  }
}
