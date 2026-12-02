/**
 * Scene ordering for the 2.5D painter's algorithm (OpenD2K src/game/scenario.cpp
 * and map_renderer draw order): sort draws by screen row (ty), then column (tx);
 * within the same cell, buildings before units. The sort is stable and the input
 * order never changes the output (tested).
 */
export interface Drawable {
  kind: "unit" | "building" | "misc";
  tx: number;
  ty: number;
  /** Tie-breaker within the same kind+cell, so the order stays deterministic. */
  index: number;
}

const KIND_ORDER: Record<Drawable["kind"], number> = { building: 0, unit: 1, misc: 2 };

export function painterOrder<T extends Drawable>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.ty !== b.ty) return a.ty - b.ty;
    if (a.tx !== b.tx) return a.tx - b.tx;
    const k = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (k !== 0) return k;
    return a.index - b.index;
  });
}

/**
 * World-space top-left of a sprite drawn for a cell, given the frame's (xoff,
 * yoff) — the frame's hotspot is the cell's top-left, so the sprite is placed at
 * (tx*32 + xoff, ty*32 + yoff) in world px, then scaled by zoom when drawing.
 */
export function spriteWorldOrigin(
  tx: number,
  ty: number,
  xoff: number,
  yoff: number,
): { x: number; y: number } {
  return { x: tx * 32 + xoff, y: ty * 32 + yoff };
}

/**
 * Cull by the sprite's full rectangle: an object whose origin is off-screen but
 * whose body overlaps the viewport must still be drawn.
 */
export function isVisible(
  worldX: number,
  worldY: number,
  w: number,
  h: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  zoom: number,
): boolean {
  const sx = (worldX - camX) * zoom;
  const sy = (worldY - camY) * zoom;
  const sw = w * zoom;
  const sh = h * zoom;
  return sx < viewW && sy < viewH && sx + sw > 0 && sy + sh > 0;
}
