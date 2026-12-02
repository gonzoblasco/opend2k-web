import { test, expect } from "vitest";
import { describeFrame, buildBlankTable, isBlank, checkGroup, TILE } from "../scripts/gate-check";
import { parseR16, type R16Frame } from "../src/formats/r16";

/**
 * Regression net for the gate itself (2026-12-02): the M2 critic gate took four
 * rounds because a "looks fine" screenshot approved a wrong art frame. These
 * tests pin the three things that made the difference measurable — native size,
 * the blank predicate, and the ratio derived from the drawn frame.
 *
 * No game data: frames are synthesised so the test always runs.
 */

function frame(over: Partial<R16Frame> = {}): R16Frame {
  return {
    type: 1, w: 2, h: 2, xoff: 0, yoff: 0, imgptr: 0, paletteptr: 1, bpp: 8,
    pixels: new Uint8Array([2, 2, 2, 2]),
    palette: new Uint16Array(256),
    ...over,
  } as R16Frame;
}

test("native size maps to tiles 1:1 (the M2 defect was a 2x multiplier)", () => {
  const f = frame({ w: 94, h: 84, pixels: new Uint8Array(94 * 84).fill(2) });
  const d = {
    frames: [f],
    blank: buildBlankTable([f]),
    ramps: [],
  } as never;
  const r = describeFrame(d, 0, 0);
  // sprite/tile ratio is what the critic measured: 94/32 = 2.938, not 5.875.
  expect(r.nativeTilesWide).toBe(2.938);
  expect(Number((r.w / TILE).toFixed(3))).toBe(2.938);
  expect(r.w).toBe(94);
});

test("blank is a 16bpp near-black predicate, not 'not 16bpp'", () => {
  // An 8bpp art frame (building/unit) is NEVER blank under the engine predicate.
  const art = frame({ bpp: 8 });
  // A type-1 16bpp tile that is 100% 0x0000 IS blank.
  const hole = frame({ bpp: 16, pixels: new Uint16Array([0, 0, 0, 0]) });
  // A type-1 16bpp tile with half its pixels is not.
  const partly = frame({ bpp: 16, pixels: new Uint16Array([1, 1, 0, 0]) });
  const blank = buildBlankTable([art, hole, partly]);
  expect(isBlank(blank, 0)).toBe(false);
  expect(isBlank(blank, 1)).toBe(true);
  expect(isBlank(blank, 2)).toBe(false);
  // Out-of-range index is not blank (never crash).
  expect(isBlank(blank, 99)).toBe(false);
});

test("a type-0 (empty) frame is reported as zero size, not as a valid draw", () => {
  const empty = frame({ type: 0, bpp: 0, w: 0, h: 0, pixels: new Uint8Array(0) });
  const d = { frames: [empty], blank: buildBlankTable([empty]), ramps: [] } as never;
  const r = describeFrame(d, 0, 0);
  expect(r.defined).toBe(true);
  expect(r.w).toBe(0);
  expect(r.h).toBe(0);
});

test("checkGroup fails when a resolved frame is zero size (known M2 debt must stay visible)", () => {
  const empty = frame({ type: 0, bpp: 0, w: 0, h: 0, pixels: new Uint8Array(0) });
  const d = {
    frames: [empty],
    blank: buildBlankTable([empty]),
    templates: {
      units: [],
      // house 0: no member matches bit 0 -> houseVersion falls back to the first
      // member of the group, which is this building (art 0).
      buildings: [{ index: 0, buildingGroup: 0, buildingArt: 0, ownerHouse: 255, artWidth: 0, artHeight: 0, directionFrames: new Uint8Array(32) }],
      art: { buildingCount: 1 },
    },
    art: {
      unitArtFirstFrame: new Int32Array(90).fill(-1),
      // art 0 -> first frame 0; first+1 = 1 does not exist -> fallback = 0.
      buildingArtFirstFrame: (() => { const a = new Int32Array(120).fill(-1); a[0] = 0; return a; })(),
    },
    ramps: [],
  } as never;
  const r = checkGroup(d, 0, 0, "building");
  // The engine's main frame is first+1; here it is out of range, so the report
  // must say so rather than silently drawing nothing.
  expect(r.ok).toBe(false);
  expect(r.reasons.join(" ")).toMatch(/zero size|not defined/);
});

test("parseR16 keeps type-0 entries as frame slots (index stability)", () => {
  // One empty byte then one real 2x2 8bpp frame with palette.
  const buf = new Uint8Array(1 + 29 + 4 + 520);
  buf[0] = 0;
  let o = 1;
  buf[o++] = 1;
  const dv = new DataView(buf.buffer);
  dv.setInt32(o, 2, true); o += 4;
  dv.setInt32(o, 2, true); o += 4;
  dv.setInt32(o, 0, true); o += 4;
  dv.setInt32(o, 0, true); o += 4;
  dv.setUint32(o, 0, true); o += 4;
  dv.setUint32(o, 1, true); o += 4; // palette block present
  buf[o++] = 8; // bpp
  buf[o++] = 0; buf[o++] = 0; buf[o++] = 0;
  buf.set([2, 2, 2, 2], o); // pixels
  const frames = parseR16(buf);
  expect(frames.length).toBe(2);
  expect(frames[0].type).toBe(0);
  expect(frames[1].type).toBe(1);
  expect(frames[1].w).toBe(2);
});
