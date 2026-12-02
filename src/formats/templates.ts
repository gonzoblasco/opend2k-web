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
  artHeight: number;
  artWidth: number;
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
  projectileArtCount: number;
  projectileArtDirections: Int32Array;
  animationArtFrames: Int32Array;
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
const NUM_EMPTY_UNIT_SIDEBAR_ICONS = 10;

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
const B_ART_H = 134;
const B_ART_W = 135;
const B_DIRF = 100;

// Table offsets relative to OFF_TABLES.
const T_UNIT_ANIM = 0;        // 90 × int32
const T_UNIT_DIR = 360;       // 90 × int32
const T_UNIT_ART_COUNT = 720; // int32
const T_UNIT_COUNT = 724;     // u8
const T_ANIM_COUNT = 725;     // int32
const T_EXPL_COUNT = 985;     // u8
const T_WEAPON_COUNT = 986;   // int32
const T_PROJ_DIRS = 990;      // 64 × int32
const T_ANIM_FRAMES = 729;     // after animationArtCount (64 × int32)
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
      artHeight: dv.getUint8(o + B_ART_H),
      artWidth: dv.getUint8(o + B_ART_W),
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
      projectileArtCount: dv.getUint8(T + T_PROJ_COUNT),
      projectileArtDirections: int32Array(dv, T + T_PROJ_DIRS, MAX_WEAPONS),
      animationArtFrames: int32Array(dv, T + T_ANIM_FRAMES, MAX_EXPLOSIONS),
    },
  };
}

function int32Array(dv: DataView, off: number, n: number): Int32Array {
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) out[i] = dv.getInt32(off + i * 4, true);
  return out;
}

/**
 * DATA.R16 art layout, mirroring computeImageIndexes (templates.cpp:20-63):
 * technical entries first, then unit art, building art, projectiles, animations,
 * icons, buildup art and building animations, each sized by the counts below.
 *
 *   unit art:     index += animFrames[i] * dirFrames[i]
 *   building art: index += dirs[i] * 2 + 1
 */
export interface ArtIndexes {
  unitArtFirstFrame: Int32Array;      // 90
  buildingArtFirstFrame: Int32Array;  // 120
  firstUnitIconFrame: number;
}

export function computeImageIndexes(t: Templates): ArtIndexes {
  const a = t.art;
  const unitArtFirstFrame = new Int32Array(MAX_UNIT_ART).fill(-1);
  let index = NUM_TECHNICAL_GRAPHICAL_ENTRIES;
  for (let i = 0; i < a.unitArtCount && i < MAX_UNIT_ART; i++) {
    unitArtFirstFrame[i] = index;
    index += a.unitArtAnimationFrames[i] * a.unitArtDirectionFrames[i];
  }
  const buildingArtFirstFrame = new Int32Array(MAX_BUILDING_ART).fill(-1);
  for (let i = 0; i < a.buildingArtCount && i < MAX_BUILDING_ART; i++) {
    buildingArtFirstFrame[i] = index;
    index += a.buildingArtDirections[i] * 2 + 1;
  }
  // projectiles -> animations -> icons
  for (let i = 0; i < a.projectileArtCount && i < MAX_WEAPONS; i++) index += a.projectileArtDirections[i];
  for (let i = 0; i < a.animationArtCount && i < MAX_EXPLOSIONS; i++) index += a.animationArtFrames[i];
  const firstUnitIconFrame = index;
  index += a.unitCount + NUM_EMPTY_UNIT_SIDEBAR_ICONS;
  return { unitArtFirstFrame, buildingArtFirstFrame, firstUnitIconFrame };
}

/**
 * House version of a unit/building group, mirroring computeHouseVersions
 * (templates.cpp:66-90): the LAST template of the group whose OwnerHouse bit
 * matches; if none, the first of that group. -1 = none.
 */
export function unitHouseVersion(t: Templates, group: number, house: number): number {
  let first = -1;
  let ver = -1;
  for (let i = 0; i < t.art.unitCount; i++) {
    if (t.units[i].unitGroup !== group) continue;
    if (first < 0) first = i;
    if (ver < 0) ver = i;
    if (t.units[i].ownerHouse & (1 << house)) ver = i;
  }
  return ver >= 0 ? ver : first;
}

export function buildingHouseVersion(t: Templates, group: number, house: number): number {
  let first = -1;
  let ver = -1;
  for (let i = 0; i < t.art.buildingCount; i++) {
    const b = t.buildings[i];
    if (b.buildingGroup !== group) continue;
    if (first < 0) first = i;
    if (ver < 0) ver = i;
    if (b.ownerHouse & (1 << house)) ver = i;
  }
  return ver >= 0 ? ver : first;
}

/** Frame of a unit group's art in direction 0 for a house, or -1. */
export function unitFrameFor(t: Templates, idx: ArtIndexes, group: number, house: number): number {
  const v = unitHouseVersion(t, group, house);
  if (v < 0) return -1;
  const art = t.units[v].unitArt;
  if (art < 0 || art >= MAX_UNIT_ART || idx.unitArtFirstFrame[art] < 0) return -1;
  return idx.unitArtFirstFrame[art];
}

/**
 * Frame of a building group's art for a house, or -1.
 *
 * The engine draws buildings at `buildingArtFirstFrame[art] + 1` (map_renderer.cpp:1644),
 * falling back to `first` only for base-only arts (no image at first+1). frameIsBlank
 * lets the caller tell a real image from an empty (type-0) slot so we prefer +1.
 */
export function buildingFrameFor(
  t: Templates,
  idx: ArtIndexes,
  group: number,
  house: number,
  frameIsBlank?: (frame: number) => boolean,
): number {
  const v = buildingHouseVersion(t, group, house);
  if (v < 0) return -1;
  const art = t.buildings[v].buildingArt;
  if (art < 0 || art >= MAX_BUILDING_ART || idx.buildingArtFirstFrame[art] < 0) return -1;
  const first = idx.buildingArtFirstFrame[art];
  const main = first + 1; // engine's main frame
  if (!frameIsBlank) return main;
  return frameIsBlank(main) ? first : main;
}
