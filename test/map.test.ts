import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseMap, MapParseError } from "../src/formats/map";
import { describe, test, expect } from "vitest";

/** Helper to load a .MAP file as ArrayBuffer if the OPEND2K_DATA env var is set */
function loadMap(relative: string): ArrayBuffer | null {
  const base = process.env.OPEND2K_DATA;
  if (!base) return null;
  const fullPath = resolve(base, relative);
  try {
    const buffer = readFileSync(fullPath);
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  } catch (e) {
    return null;
  }
}

describe("parseMap – real files", () => {
  const mapA = loadMap("maps/6PLAY4.MAP");
  const mapB = loadMap("Missions/A1V1.MAP");

  // A SKIP must NOT count as a pass: use the real vitest skip so the runner
  // reports it as skipped and prints the count explicitly.
  test.skipIf(!mapA)("6PLAY4.MAP dimensions", () => {
    const { width, height } = parseMap(mapA as ArrayBuffer);
    expect(width).toBe(90);
    expect(height).toBe(80);
  });

  test.skipIf(!mapB)("A1V1.MAP dimensions", () => {
    const { width, height } = parseMap(mapB as ArrayBuffer);
    expect(width).toBe(28);
    expect(height).toBe(24);
  });
});

describe("parseMap – edge cases", () => {
  test("reject zero dimensions", () => {
    const buf = new Uint16Array([0, 0]).buffer;
    expect(() => parseMap(buf)).toThrow(MapParseError);
  });

  test("reject truncated file", () => {
    // correct header for 2x2 map would be 4 + 4*4 = 20 bytes, provide only 10
    const header = new Uint16Array([2, 2]); // width=2 height=2
    const partial = new Uint8Array(10);
    const combined = new Uint8Array(header.buffer.byteLength + partial.byteLength);
    combined.set(new Uint8Array(header.buffer), 0);
    combined.set(partial, header.buffer.byteLength);
    expect(() => parseMap(combined.buffer)).toThrow(MapParseError);
  });
});

