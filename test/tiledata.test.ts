import { test, expect, describe } from "vitest";
import { readFileSync } from "node:fs";
import { parseMap, type ParsedMap } from "../src/formats/map";
import { parseTiledata, resolveSpecial } from "../src/formats/tiledata";
import { buildEntities } from "../src/sim/entities";

function loadMap(rel: string): ParsedMap | null {
  const base = process.env.OPEND2K_DATA;
  if (!base) return null;
  const buf = readFileSync(`${base}/${rel}`);
  const ab = new ArrayBuffer(buf.byteLength);
  new Uint8Array(ab).set(buf);
  return parseMap(ab);
}

const hasData = !!process.env.OPEND2K_DATA;

describe("TILEDATA synthetic", () => {
  test("rejects a wrong-size buffer", () => {
    expect(() => parseTiledata(new Uint8Array(10))).toThrow(/4000/);
  });

  test("decodes extended unit encoding 0x4000|side<<6|type", () => {
    const v = 0x4000 | (3 << 6) | 12;
    expect(resolveSpecial(v, [])).toEqual({ kind: "unit", side: 3, type: 12 });
  });

  test("decodes extended building encoding 0x2000|side<<7|type", () => {
    const v = 0x2000 | (5 << 7) | 30;
    expect(resolveSpecial(v, [])).toEqual({ kind: "building", side: 5, type: 30 });
  });
});

describe("TILEDATA + specials on real data", () => {
  test.skipIf(!hasData)("TILEDATA.BIN parses to 1000 entries; spice 1/2 excluded", () => {
    const buf = readFileSync(`${process.env.OPEND2K_DATA}/bin/TILEDATA.BIN`);
    const table = parseTiledata(buf);
    expect(table).toHaveLength(1000);
    expect(table[1]).toEqual({ index: 0xffff, side: 255, type: 255 });
    expect(table[2]).toEqual({ index: 0xffff, side: 255, type: 255 });
    expect(resolveSpecial(1, table)).toBeNull();
    expect(resolveSpecial(2, table)).toBeNull();
  });

  test.skipIf(!hasData)("6PLAY4.MAP -> 23 entities", () => {
    const map = loadMap("maps/6PLAY4.MAP")!;
    const table = parseTiledata(readFileSync(`${process.env.OPEND2K_DATA}/bin/TILEDATA.BIN`));
    expect(buildEntities(map, table)).toHaveLength(23);
  });

  test.skipIf(!hasData)("A1V1.MAP -> 15 entities", () => {
    const map = loadMap("Missions/A1V1.MAP")!;
    const table = parseTiledata(readFileSync(`${process.env.OPEND2K_DATA}/bin/TILEDATA.BIN`));
    expect(buildEntities(map, table)).toHaveLength(15);
  });
});
