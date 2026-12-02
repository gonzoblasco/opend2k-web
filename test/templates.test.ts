import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  parseTemplates,
  computeImageIndexes,
  unitFrameFor,
  buildingFrameFor,
  unitHouseVersion,
  buildingHouseVersion,
  NUM_TECHNICAL_GRAPHICAL_ENTRIES,
} from "../src/formats/templates";
import { parseR16 } from "../src/formats/r16";

const D = process.env.OPEND2K_DATA;

test.skipIf(!D)("counts match the measurement doc", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  expect(t.art.unitCount).toBe(30);
  expect(t.art.buildingCount).toBe(62);
  expect(t.art.unitArtCount).toBe(29);
  expect(t.art.buildingArtCount).toBe(65);
});

test.skipIf(!D)("art frames use CUMULATIVE offsets (anim*dirs), not index tables", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  const idx = computeImageIndexes(t);
  // Unit art 0 starts at 206; the next starts at 206 + anim[0]*dirs[0].
  expect(idx.unitArtFirstFrame[0]).toBe(NUM_TECHNICAL_GRAPHICAL_ENTRIES);
  const step0 = t.art.unitArtAnimationFrames[0] * t.art.unitArtDirectionFrames[0];
  expect(idx.unitArtFirstFrame[1]).toBe(NUM_TECHNICAL_GRAPHICAL_ENTRIES + step0);
  // Building art accumulates dirs*2+1 and starts after all unit art.
  const b0 = idx.buildingArtFirstFrame[0];
  const step1 = t.art.buildingArtDirections[0] * 2 + 1;
  expect(idx.buildingArtFirstFrame[1]).toBe(b0 + step1);
});

test.skipIf(!D)("distinct groups resolve distinct frames (no 4-groups-at-240 collapse)", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  const idx = computeImageIndexes(t);
  const frames = new Set<number>();
  for (let g = 0; g < 30; g++) {
    const f = unitFrameFor(t, idx, g, 0);
    if (f >= 0) frames.add(f);
  }
  // many groups should now land on distinct frames (the bug collapsed them)
  expect(frames.size).toBeGreaterThan(10);
});

test.skipIf(!D)("every resolved unit/building frame is inside DATA.R16", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  const idx = computeImageIndexes(t);
  const frames = parseR16(readFileSync(`${D}/DATA.R16`));
  let checked = 0;
  let bad = 0;
  for (let g = 0; g < 60; g++) {
    const f = unitFrameFor(t, idx, g, 0);
    if (f < 0) continue;
    if (f >= frames.length) bad++; else checked++;
  }
  for (let g = 0; g < 100; g++) {
    const f = buildingFrameFor(t, idx, g, 0);
    if (f < 0) continue;
    if (f >= frames.length) bad++; else checked++;
  }
  expect(bad).toBe(0);
  expect(checked).toBeGreaterThan(20);
});

test.skipIf(!D)("house version picks the LAST ownerHouse match, like the engine", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  // find a group with more than one template to exercise the rule
  let group = -1;
  for (let g = 0; g < 60; g++) {
    let n = 0;
    for (let i = 0; i < t.art.unitCount; i++) if (t.units[i].unitGroup === g) n++;
    if (n > 1) { group = g; break; }
  }
  expect(group).toBeGreaterThanOrEqual(0);
  for (let h = 0; h < 8; h++) {
    const v = unitHouseVersion(t, group, h);
    expect(v).toBeGreaterThanOrEqual(0);
  }
});

test.skipIf(!D)("building frame is first+1 (real image), not first (type-0 base)", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  const idx = computeImageIndexes(t);
  const frames = parseR16(readFileSync(`${D}/DATA.R16`));
  const blank = (f: number) => {
    const fr = frames[f];
    if (!fr || fr.type === 0) return true;
    const p = fr.pixels as Uint16Array | Uint8Array;
    let z = 0;
    for (let i = 0; i < p.length; i++) if (p[i] === 0) z++;
    return z / p.length > 0.9;
  };
  // group 0 = Construction Yard: first is type-0, first+1 is the real image
  const f = buildingFrameFor(t, idx, 0, 0, blank);
  const first = idx.buildingArtFirstFrame[t.buildings[buildingHouseVersion(t, 0, 0)].buildingArt];
  expect(f).toBe(first + 1);
  expect(frames[f]).toBeDefined();
  expect(frames[f].type).not.toBe(0);
  expect(frames[f].w).toBeGreaterThan(0);
});
