/**
 * bin/Templates.bin parser (OpenD2K src/formats/templates.hpp).
 *
 * Packed little-endian, 133140 bytes:
 *   60 × UnitTemplate (256 B), 100 × BuildingTemplate (268 B),
 *   64 × WeaponTemplate (28 B), 64 × ExplosionTemplate (8 B),
 *   then art tables. Offsets below were derived field-by-field from the struct
 *   definitions and total exactly 133140 (verified against the real file).
 *
 * Only the fields M2's art path needs are exposed.
 */

export interface UnitTemplate {
  index: number;
  ownerHouse: number;
  unitGroup: number;
  unitArt: number; // -1 = no art
  barrelArt: number;
  isInfantry: boolean;
  directionFrames: Uint8Array; // 32 bytes at offset 60
}

export interface BuildingTemplate {
  index: number;
  ownerHouse: number;
  buildingArt: number;
  buildingGroup: number;
  directionFrames: Uint8Array; // 32 bytes at offset 100
}

export interface ArtTables {
  unitArtCount: number;
  unitArtAnimationFrames: Int32Array;
  unitArtDirectionFrames: Int32Array;
  buildingArtCount: number;
  buildingArtDirections: Int32Array;
  unitCount: number;
  buildingCount: number;
  animationArtCount: number;
  weaponCount: number;
}

export interface Templates {
  units: UnitTemplate[];
  buildings: BuildingTemplate[];
  art: ArtTables;
}

export const TEMPLATES_BIN_SIZE = 133140;
/** First DATA.R16 frame of unit/building art (earlier frames are UI/technical). */
export const NUM_TECHNICAL_GRAPHICAL_ENTRIES = 206;

const UNIT_SIZE = 256;
const BUILDING_SIZE = 268;
const WEAPON_SIZE = 28;
const EXPLOSION_SIZE = 8;
const MAX_UNITS = 60;
const MAX_BUILDINGS = 100;
const MAX_WEAPONS = 64;
const MAX_EXPLOSIONS = 64;
const MAX_UNIT_ART = 90;
const MAX_BUILDING_ART = 120;

const OFF_BUILDINGS = MAX_UNITS * UNIT_SIZE; // 15360
const OFF_WEAPONS = OFF_BUILDINGS + MAX_BUILDINGS * BUILDING_SIZE; // 42160
const OFF_EXPLOSIONS = OFF_WEAPONS + MAX_WEAPONS * WEAPON_SIZE; // 43952
const OFF_TABLES = OFF_EXPLOSIONS + MAX_EXPLOSIONS * EXPLOSION_SIZE; // 44464

// Field offsets inside each struct (packed).
const U_OWNER = 0;
const U_GROUP = 1;
const U_INFANTRY = 17;
const U_ART = 20;
const U_BARREL_ART = 24;
const U_DIRF = 60;

const B_OWNER = 4;
const B_ART = 20;
const B_GROUP = 136;
const B_DIRF = 100;

// Table offsets relative to OFF_TABLES.
const T_UNIT_ANIM = 0;        // 90 × int32
const T_UNIT_DIR = 360;       // 90 × int32
const T_UNIT_ART_COUNT = 720; // int32
const T_UNIT_COUNT = 724;     // u8
const T_ANIM_COUNT = 725;     // int32
const T_EXPL_COUNT = 985;     // u8
const T_WEAPON_COUNT = 986;   // int32
const T_PROJ_COUNT = 1246;    // u8
const T_BLD_ART_COUNT = 1247; // int32
const T_BLD_DIRS = 1251;      // 120 × int32
const T_BLD_COUNT = 1731;     // u8

export function parseTemplates(buf: Uint8Array): Templates {
  if (buf.byteLength < TEMPLATES_BIN_SIZE) {
    throw new Error(`Templates.bin: expected at least ${TEMPLATES_BIN_SIZE} bytes, got ${buf.byteLength}`);
  }
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  const units: UnitTemplate[] = [];
  for (let i = 0; i < MAX_UNITS; i++) {
    const o = i * UNIT_SIZE;
    units.push({
      index: i,
      ownerHouse: dv.getUint8(o + U_OWNER),
      unitGroup: dv.getUint8(o + U_GROUP),
      unitArt: dv.getInt32(o + U_ART, true),
      barrelArt: dv.getInt32(o + U_BARREL_ART, true),
      isInfantry: dv.getUint8(o + U_INFANTRY) !== 0,
      directionFrames: buf.subarray(o + U_DIRF, o + U_DIRF + 32),
    });
  }

  const buildings: BuildingTemplate[] = [];
  for (let i = 0; i < MAX_BUILDINGS; i++) {
    const o = OFF_BUILDINGS + i * BUILDING_SIZE;
    buildings.push({
      index: i,
      ownerHouse: dv.getUint8(o + B_OWNER),
      buildingArt: dv.getInt32(o + B_ART, true),
      buildingGroup: dv.getUint8(o + B_GROUP),
      directionFrames: buf.subarray(o + B_DIRF, o + B_DIRF + 32),
    });
  }

  const T = OFF_TABLES;
  return {
    units,
    buildings,
    art: {
      unitArtCount: dv.getInt32(T + T_UNIT_ART_COUNT, true),
      unitArtAnimationFrames: int32Array(dv, T + T_UNIT_ANIM, MAX_UNIT_ART),
      unitArtDirectionFrames: int32Array(dv, T + T_UNIT_DIR, MAX_UNIT_ART),
      buildingArtCount: dv.getInt32(T + T_BLD_ART_COUNT, true),
      buildingArtDirections: int32Array(dv, T + T_BLD_DIRS, MAX_BUILDING_ART),
      unitCount: dv.getUint8(T + T_UNIT_COUNT),
      buildingCount: dv.getUint8(T + T_BLD_COUNT),
      animationArtCount: dv.getInt32(T + T_ANIM_COUNT, true),
      weaponCount: dv.getInt32(T + T_WEAPON_COUNT, true),
    },
  };
}

function int32Array(dv: DataView, off: number, n: number): Int32Array {
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[i] = dv.getInt32(off + i * 4, true);
  return out;
}

/** First DATA.R16 frame of a unit's art (direction 0), or -1. */
export function unitArtFrame(t: Templates, unitArtIndex: number): number {
  if (unitArtIndex < 0 || unitArtIndex >= t.art.unitArtCount || unitArtIndex >= t.art.unitArtAnimationFrames.length) return -1;
  return NUM_TECHNICAL_GRAPHICAL_ENTRIES + t.art.unitArtAnimationFrames[unitArtIndex];
}

/** First DATA.R16 frame of a building's art, or -1. */
export function buildingArtFrame(t: Templates, buildingArtIndex: number): number {
  if (buildingArtIndex < 0 || buildingArtIndex >= t.art.buildingArtCount || buildingArtIndex >= t.art.buildingArtDirections.length) return -1;
  return NUM_TECHNICAL_GRAPHICAL_ENTRIES + t.art.buildingArtDirections[buildingArtIndex];
}

/**
 * Templates for a unit group, filtered to a house. `unitGroup` in TILEDATA is the
 * group id; a group has one template per house version (ownerHouse bitmask).
 * Falls back to the first template of that group when no house matches.
 */
export function unitTemplateForGroup(t: Templates, group: number, house: number): UnitTemplate | null {
  let fallback: UnitTemplate | null = null;
  for (let i = 0; i < t.art.unitCount; i++) {
    const u = t.units[i];
    if (u.unitGroup !== group) continue;
    if (fallback === null) fallback = u;
    if (u.ownerHouse & (1 << house)) return u;
  }
  return fallback;
}

export function buildingTemplateForGroup(t: Templates, group: number, house: number): BuildingTemplate | null {
  let fallback: BuildingTemplate | null = null;
  for (let i = 0; i < t.art.buildingCount; i++) {
    const b = t.buildings[i];
    if (b.buildingGroup !== group) continue;
    if (fallback === null) fallback = b;
    if (b.ownerHouse & (1 << house)) return b;
  }
  return fallback;
}
