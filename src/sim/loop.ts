import type { World } from "./world";

/** A scripted order. `kind` 0 = move: shift unit `unit` by `value` in 16.16 px on x. */
export interface Order {
  tick: number;
  side: number;
  seq: number;
  kind: number;
  unit: number;
  value: number;
}

/** Canonical order: (tick, side, seq). Reordering the input must not change it. */
export function canonicalOrder(orders: readonly Order[]): Order[] {
  return [...orders].sort(
    (p, q) => p.tick - q.tick || p.side - q.side || p.seq - q.seq,
  );
}

function applyOrder(world: World, o: Order): void {
  if (o.kind === 0 && world.units[o.unit]) {
    world.units[o.unit].x = (world.units[o.unit].x + o.value) | 0;
  }
}

/** Run `ticks` fixed steps, applying each tick's orders in canonical order. */
export function runTicks(world: World, ticks: number, orders: readonly Order[] = []): void {
  const sorted = canonicalOrder(orders);
  let i = 0;
  for (let t = 0; t < ticks; t++) {
    while (i < sorted.length && sorted[i].tick === world.tick) {
      applyOrder(world, sorted[i]);
      i++;
    }
    world.advance();
  }
}
