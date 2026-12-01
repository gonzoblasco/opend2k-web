import type { ParsedMap } from "../formats/map";
import { resolveSpecial, type Entity, type TileDataEntry } from "../formats/tiledata";
import { TILE, type Camera } from "../render/camera";

/** Extract every entity placed in the map's `special` layer. */
export function buildEntities(map: ParsedMap, table: TileDataEntry[]): Entity[] {
  const out: Entity[] = [];
  const n = map.width * map.height;
  for (let i = 0; i < n; i++) {
    const v = map.specials[i];
    if (!v) continue;
    const r = resolveSpecial(v, table);
    if (!r) continue; // spice / nothing
    out.push({ ...r, tx: i % map.width, ty: Math.floor(i / map.width) });
  }
  return out;
}

// House/side marker colours (Dune-like): 0 green, 1 blue, 2 red, 3 purple, 4 cyan, 5 yellow, 6 grey, 7 black.
const SIDE_COLORS = ["#3fbf3f", "#3f6fff", "#e23f3f", "#a03fd0", "#2fc7c7", "#e5d33a", "#9aa0a6", "#1a1a1a"];

/** Draw a small coloured marker per entity at its cell centre (M1: markers, not sprites). */
export function drawEntities(
  ctx: CanvasRenderingContext2D,
  entities: Entity[],
  cam: Camera,
  viewW: number,
  viewH: number,
): void {
  const s = 10 * cam.zoom;
  for (const e of entities) {
    const cx = (e.tx * TILE + TILE / 2 - cam.x) * cam.zoom;
    const cy = (e.ty * TILE + TILE / 2 - cam.y) * cam.zoom;
    if (cx < -s || cy < -s || cx > viewW + s || cy > viewH + s) continue;
    ctx.fillStyle = SIDE_COLORS[e.side] ?? "#ffffff";
    ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - s / 2 + 0.5, cy - s / 2 + 0.5, s - 1, s - 1);
  }
}
