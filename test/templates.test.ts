import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseTemplates, unitArtFrame, buildingArtFrame, NUM_TECHNICAL_GRAPHICAL_ENTRIES } from "../src/formats/templates";
import { parseR16 } from "../src/formats/r16";

const D = process.env.OPEND2K_DATA;

test.skipIf(!D)("Templates.bin counts match the measurement doc", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  expect(t.art.unitCount).toBe(30);
  expect(t.art.buildingCount).toBe(62);
  expect(t.art.unitArtCount).toBe(29);
  expect(t.art.buildingArtCount).toBe(65);
  const groups = new Set(t.units.slice(0, t.art.unitCount).map((u) => u.unitGroup));
  expect(groups.size).toBe(26);
});

test.skipIf(!D)("every resolved unit/building frame lands inside DATA.R16", () => {
  const t = parseTemplates(readFileSync(`${D}/bin/Templates.bin`));
  const frames = parseR16(readFileSync(`${D}/DATA.R16`));
  let checked = 0;
  let outOfRange = 0;
  for (let i = 0; i < t.art.unitCount; i++) {
    const f = unitArtFrame(t, t.units[i].unitArt);
    if (t.units[i].unitArt < 0) continue;
    expect(f).toBeGreaterThanOrEqual(NUM_TECHNICAL_GRAPHICAL_ENTRIES);
    if (f >= frames.length) outOfRange++; else checked++;
  }
  for (let i = 0; i < t.art.buildingCount; i++) {
    const b = t.buildings[i];
    if (b.buildingArt < 0) continue;
    const f = buildingArtFrame(t, b.buildingArt);
    expect(f).toBeGreaterThanOrEqual(NUM_TECHNICAL_GRAPHICAL_ENTRIES);
    if (f >= frames.length) outOfRange++; else checked++;
  }
  expect(outOfRange).toBe(0);
  expect(checked).toBeGreaterThan(60);
});
