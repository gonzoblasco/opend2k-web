import { test, expect, describe } from "vitest";
import { World, FIX } from "../src/sim/world";
import { runTicks, canonicalOrder, type Order } from "../src/sim/loop";

describe("World / 16.16", () => {
  test("0x10000 == 1.0 px in fixed point", () => {
    expect(FIX).toBe(0x10000);
    expect(0x10000 / FIX).toBe(1.0);
  });

  test("an order adding 0x10000 shifts x by exactly one pixel", async () => {
    const w = new World(1);
    w.addAtCell(0, 22, 0, 0);
    const before = w.units[0].x;
    runTicks(w, 1, [{ tick: 0, side: 0, seq: 0, kind: 0, unit: 0, value: 0x10000 }]);
    expect(w.units[0].x - before).toBe(0x10000);
    expect((w.units[0].x - before) / FIX).toBe(1);
  });
});

describe("determinism", () => {
  test("same map+seed+ticks -> same hash; different seed -> different hash", async () => {
    const build = (seed: number) => {
      const w = new World(seed);
      w.addAtCell(0, 22, 3, 4);
      w.addAtCell(1, 22, 10, 10);
      runTicks(w, 600, []);
      return w.stateHash();
    };
    const h1 = await build(1);
    const h1b = await build(1);
    const h2 = await build(2);
    expect(h1).toBe(h1b);
    expect(h2).not.toBe(h1);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  test("reordering the order input does NOT change the hash", async () => {
    const orders: Order[] = [
      { tick: 0, side: 1, seq: 2, kind: 0, unit: 1, value: 0x10000 },
      { tick: 0, side: 0, seq: 1, kind: 0, unit: 0, value: 0x20000 },
      { tick: 2, side: 0, seq: 0, kind: 0, unit: 0, value: 0x10000 },
    ];
    const a = new World(7);
    a.addAtCell(0, 22, 0, 0);
    a.addAtCell(1, 22, 1, 1);
    runTicks(a, 5, orders);

    const b = new World(7);
    b.addAtCell(0, 22, 0, 0);
    b.addAtCell(1, 22, 1, 1);
    runTicks(b, 5, [...orders].reverse());

    expect(await a.stateHash()).toBe(await b.stateHash());
    expect(a.toBuffer()).toEqual(b.toBuffer());
  });

  test("canonicalOrder sorts by (tick, side, seq)", () => {
    const o: Order[] = [
      { tick: 1, side: 0, seq: 0, kind: 0, unit: 0, value: 0 },
      { tick: 0, side: 1, seq: 5, kind: 0, unit: 0, value: 0 },
      { tick: 0, side: 0, seq: 9, kind: 0, unit: 0, value: 0 },
    ];
    expect(canonicalOrder(o).map((x) => `${x.tick}:${x.side}:${x.seq}`)).toEqual([
      "0:0:9", "0:1:5", "1:0:0",
    ]);
  });
});
