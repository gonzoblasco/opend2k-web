import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseMap, splitLayers, CONCRETE_TILES } from "../src/formats/map";

const D = process.env.OPEND2K_DATA;

test("synthetic: concrete bit and spice bits decode", () => {
  // 2x1 map: cell0 concrete+some bits, cell1 spice amount 1 in high bits
  const buf = new ArrayBuffer(4 + 4 * 2);
  const dv = new DataView(buf);
  dv.setUint16(0, 2, true);
  dv.setUint16(2, 1, true);
  dv.setUint16(4, 0x1000 | 47, true); // concrete + tile 47
  dv.setUint16(6, 0, true);
  dv.setUint16(8, (1 << 13) | 48, true); // spice amount 1 + tile 48
  dv.setUint16(10, 0, true);
  const map = parseMap(buf);
  const { ground, spice, concrete } = splitLayers(map);
  expect(concrete[0]).toBe(1);
  expect(ground[0]).toBe(CONCRETE_TILES[0]); // (0+0)%3 = 0
  expect(spice[1]).toBe(1);
  expect(ground[1]).toBe(48);
});

test.skipIf(!D)("real map: splitLayers covers all cells; ground indices <= 799", () => {
  const b = readFileSync(`${D}/maps/6PLAY4.MAP`);
  const ab = new ArrayBuffer(b.length); new Uint8Array(ab).set(b);
  const map = parseMap(ab, { allowTrailingBytes: true });
  const { ground } = splitLayers(map);
  expect(ground.length).toBe(map.width * map.height);
  let bad = 0;
  for (const t of ground) if (t > 799) bad++;
  expect(bad).toBe(0);
});

test.skipIf(!D)("parseMap tolerates trailing bytes when asked", () => {
  const b = readFileSync(`${D}/maps/6PLAY4.MAP`);
  const extra = new Uint8Array(b.length + 95);
  extra.set(b);
  const map = parseMap(extra.buffer, { allowTrailingBytes: true });
  expect(map.width).toBe(90);
});
