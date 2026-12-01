import type { ParsedMap } from "../formats/map";
import { TILE, type Camera } from "./camera";

/**
 * Draws the classic 2D terrain: a square grid of 32-px cells, cell (tx,ty) at
 * (tx*32, ty*32). This mirrors OpenD2K's map_renderer.cpp (955-972) — the art is
 * what looks isometric, not a projection. Tiles whose index is 0 are left as
 * empty background. Culling limits work to the tiles inside the viewport.
 */
export function drawTerrain(
  ctx: CanvasRenderingContext2D,
  map: ParsedMap,
  atlas: CanvasImageSource,
  cam: Camera,
  viewW: number,
  viewH: number,
): void {
  ctx.imageSmoothingEnabled = false; // integer upscale, crisp tiles
  ctx.fillStyle = "#101014";
  ctx.fillRect(0, 0, viewW, viewH);

  const zoom = cam.zoom;
  const step = TILE * zoom; // on-screen size of one cell

  const startTx = Math.max(0, Math.floor(cam.x / TILE));
  const startTy = Math.max(0, Math.floor(cam.y / TILE));
  const endTx = Math.min(map.width - 1, Math.floor((cam.x + viewW / zoom) / TILE));
  const endTy = Math.min(map.height - 1, Math.floor((cam.y + viewH / zoom) / TILE));

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const tile = map.tiles[ty * map.width + tx];
      if (tile === 0) continue; // empty cell
      const sx = (tile % 40) * TILE;
      const sy = Math.floor(tile / 40) * TILE;
      const dx = (tx * TILE - cam.x) * zoom;
      const dy = (ty * TILE - cam.y) * zoom;
      ctx.drawImage(atlas, sx, sy, TILE, TILE, dx, dy, step, step);
    }
  }
}
