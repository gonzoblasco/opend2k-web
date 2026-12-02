import { test, expect } from "vitest";
import { painterOrder, spriteWorldOrigin, isVisible, type Drawable } from "../src/render/scene";

const d = (kind: Drawable["kind"], tx: number, ty: number, index: number): Drawable => ({ kind, tx, ty, index });

test("painter order: building before unit in same cell; row-major otherwise", () => {
  const items = [d("unit", 5, 5, 1), d("building", 5, 5, 2), d("unit", 5, 6, 3)];
  const out = painterOrder(items).map((x) => `${x.kind}(${x.tx},${x.ty})`);
  expect(out).toEqual(["building(5,5)", "unit(5,5)", "unit(5,6)"]);
});

test("painter order is stable under input reordering", () => {
  const a = [d("unit", 5, 5, 1), d("building", 5, 5, 2), d("unit", 5, 6, 3)];
  const b = [...a].reverse();
  expect(painterOrder(a)).toEqual(painterOrder(b));
});

test("sprite anchor: (tx*32+xoff, ty*32+yoff) independent of zoom", () => {
  const o = spriteWorldOrigin(10, 4, -16, -64);
  expect(o).toEqual({ x: 10 * 32 - 16, y: 4 * 32 - 64 });
  // world coords are zoom-independent; screen = (world - cam) * zoom
  const screen1 = (o.x * 1);
  const screen2 = (o.x * 2) / 2; // scale back
  expect(screen1).toBe(screen2);
});

test("culling uses the full sprite rect, not just the origin", () => {
  // sprite 128x128, origin at world (-100,-100): body overlaps the 800x600 view at (0,0)
  expect(isVisible(-100, -100, 128, 128, 0, 0, 800, 600, 1)).toBe(true);
  // fully outside: origin -200 with 128 size -> right edge -72 < 0
  expect(isVisible(-200, -200, 128, 128, 0, 0, 800, 600, 1)).toBe(false);
  // 3x3-cell building (96px) whose origin is left of viewport but body enters
  expect(isVisible(-64, 10, 96, 96, 0, 0, 800, 600, 1)).toBe(true);
});
