#!/usr/bin/env node
/**
 * CLI: `npm run sim:hash -- --map maps/6PLAY4.MAP --ticks 600 --seed 1`
 *
 * Builds a World from the real map + TILEDATA entities, runs the fixed-tick
 * loop with no scripted orders, and prints the canonical state hash. Identical
 * input (map, seed, ticks) must print the identical hash on Node and browser.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseMap } from "../src/formats/map";
import { parseTiledata } from "../src/formats/tiledata";
import { buildEntities } from "../src/sim/entities";
import { World } from "../src/sim/world";
import { runTicks } from "../src/sim/loop";

function arg(name: string, dflt: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

async function main(): Promise<void> {
  const mapRel = arg("map", "maps/6PLAY4.MAP");
  const ticks = Number(arg("ticks", "600"));
  const seed = Number(arg("seed", "1"));

  const root = process.env.OPEND2K_DATA;
  if (!root) throw new Error("OPEND2K_DATA is not set");

  const mapBuf = readFileSync(resolve(root, mapRel));
  const mapAb = new ArrayBuffer(mapBuf.byteLength);
  new Uint8Array(mapAb).set(mapBuf);
  const map = parseMap(mapAb);

  const tdBuf = readFileSync(resolve(root, "bin/TILEDATA.BIN"));
  const table = parseTiledata(tdBuf);
  const entities = buildEntities(map, table);

  const world = new World(seed);
  for (const e of entities) world.addAtCell(e.side, e.type, e.tx, e.ty);

  runTicks(world, ticks, []);

  const hash = await world.stateHash();
  console.log(hash);
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
