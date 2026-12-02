import { test, expect, describe } from "vitest";
import { readFileSync } from "node:fs";
import { FixedClock } from "../src/sim/clock";
import { Random } from "../src/sim/random";

describe("FixedClock (25 Hz, 40 ms)", () => {
  test("1000 ms in ONE frame -> 25 ticks", () => {
    const c = new FixedClock();
    expect(c.advance(1000)).toBe(25);
  });

  test("1000 ms as 10x100 ms -> 25 ticks", () => {
    const c = new FixedClock();
    let ticks = 0;
    for (let i = 0; i < 10; i++) ticks += c.advance(100);
    expect(ticks).toBe(25);
  });

  test("1000 ms as 60 irregular frames -> 25 ticks", () => {
    const c = new FixedClock();
    const frames: number[] = [];
    let total = 0;
    for (let i = 0; i < 59; i++) {
      const f = 5 + ((i * 7) % 23);
      frames.push(f);
      total += f;
    }
    frames.push(1000 - total); // top up to exactly 1000 with a final frame
    let ticks = 0;
    for (const f of frames) ticks += c.advance(f);
    expect(ticks).toBe(25);
  });

  test("41 ms -> 1 tick, 1 ms remainder", () => {
    const c = new FixedClock();
    expect(c.advance(41)).toBe(1);
    expect(c.remainder).toBe(1);
  });

  test("spiral guard clamps a 5000 ms stall to one second", () => {
    const c = new FixedClock();
    expect(c.advance(5000)).toBe(25); // 1000 ms cap -> 25 ticks, not 125
  });
});

describe("Random (MSVC rand)", () => {
  const golden = JSON.parse(readFileSync(new URL("./rng.golden.json", import.meta.url), "utf8"));

  test(`seed ${golden.seed} matches golden values; state after 5 = ${golden.stateAfter5Hex}`, () => {
    const rng = new Random(golden.seed);
    for (let i = 0; i < golden.count; i++) {
      const v = rng.next();
      if (v !== golden.values[i]) {
        throw new Error(`RNG diverged at index ${i}: got ${v}, expected ${golden.values[i]}`);
      }
      if (i === 4) expect(rng.currentSeed()).toBe(golden.stateAfter5);
    }
    expect(rng.currentSeed()).toBe(golden.finalState);
  });
});
