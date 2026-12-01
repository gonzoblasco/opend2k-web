import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseMap, type ParsedMap } from "../src/formats/map";
import { drawTerrain } from "../src/render/terrain";

/**
 * Measures the CPU cost of the terrain draw loop (the same drawTerrain used in
 * the browser) over 300 frames on the 90x80 skirmish map. The 2D context is a
 * stub: drawImage is a no-op, so this is the JS-side loop + culling + call
 * overhead, NOT GPU compositing. Machine: Mac mini (gateway).
 */
function loadMap(rel: string): ParsedMap | null {
  const base = process.env.OPEND2K_DATA;
  if (!base) return null;
  const buf = readFileSync(`${base}/${rel}`);
  const ab = new ArrayBuffer(buf.byteLength);
  new Uint8Array(ab).set(buf);
  return parseMap(ab);
}

test.skipIf(!process.env.OPEND2K_DATA)("drawTerrain CPU cost, 300 frames (90x80)", () => {
  const map = loadMap("maps/6PLAY4.MAP");
  expect(map).not.toBeNull();
  let draws = 0;
  const ctx = {
    imageSmoothingEnabled: false,
    fillStyle: "",
    fillRect() {},
    drawImage() { draws++; },
  } as unknown as CanvasRenderingContext2D;
  const atlas = {} as unknown as CanvasImageSource;
  const cam = { x: 0, y: 0, zoom: 1 };

  for (let i = 0; i < 10; i++) drawTerrain(ctx, map!, atlas, cam, 1280, 800); // warmup
  draws = 0;
  const N = 300;
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    cam.x = (i % 2) * 16;
    drawTerrain(ctx, map!, atlas, cam, 1280, 800);
  }
  const ms = (performance.now() - t0) / N;
  // eslint-disable-next-line no-console
  console.log(`BENCH drawTerrain: ${ms.toFixed(3)} ms/frame over ${N} frames (${draws} drawImage calls, 90x80, stub ctx)`);
  expect(ms).toBeGreaterThan(0);
});
