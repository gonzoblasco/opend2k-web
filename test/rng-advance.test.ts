import { test, expect } from "vitest";
import { World, RNG_DRAWS_PER_TICK } from "../src/sim/world";

test("advance() consumes exactly RNG_DRAWS_PER_TICK values per tick, independent of entity count", () => {
  const w0 = new World(1);
  const w50 = new World(1);
  for (let i = 0; i < 50; i++) w50.addAtCell(0, 0, i % 10, 0);
  for (let t = 0; t < 600; t++) { w0.advance(); w50.advance(); }
  // same final RNG seed regardless of entity count
  expect(w0.rng.currentSeed()).toBe(w50.rng.currentSeed());
  // and the seed advanced exactly 600 * RNG_DRAWS_PER_TICK draws from seed 1
  const ref = new World(1);
  for (let i = 0; i < 600 * RNG_DRAWS_PER_TICK; i++) ref.rng.next();
  expect(w0.rng.currentSeed()).toBe(ref.rng.currentSeed());
});

test("600 ticks on two instances with same seed -> same final seed and same hash", async () => {
  const build = () => { const w = new World(7); w.addAtCell(0, 22, 3, 4); w.addAtCell(1, 22, 10, 10); for (let i = 0; i < 600; i++) w.advance(); return w; };
  const a = build();
  const b = build();
  expect(a.rng.currentSeed()).toBe(b.rng.currentSeed());
  expect(await a.stateHash()).toBe(await b.stateHash());
});
