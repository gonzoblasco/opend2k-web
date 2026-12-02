import type { ParsedMap } from "../formats/map";
import { TILE, type Camera } from "./camera";

/**
 * Draws the classic 2D terrain: a square grid of 32-px cells, cell (tx,ty) at
 * (tx*32, ty*32), mirroring OpenD2K's map_renderer.cpp (955-972).
 *
 * `map` here is the GROUND layer produced by splitLayers() (concrete/spice already
 * resolved, tile index in the low 12 bits). Nothing is borrowed from neighbours
 * and nothing is guessed: each cell draws its own ground tile.
 */
export function drawTerrain(
  ctx: CanvasRenderingContext2D,
  map: ParsedMap,
  atlas: CanvasImageSource,
  cam: Camera,
  viewW: number,
  viewH: number,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#101014";
  ctx.fillRect(0, 0, viewW, viewH);

  const zoom = cam.zoom;
  const step = TILE * zoom;
  const W = map.width;
  const H = map.height;

  const tileOf = (i: number): number => map.tiles[i] & 0x0fff;

  const startTx = Math.max(0, Math.floor(cam.x / TILE));
  const startTy = Math.max(0, Math.floor(cam.y / TILE));
  const endTx = Math.min(W - 1, Math.floor((cam.x + viewW / zoom) / TILE));
  const endTy = Math.min(H - 1, Math.floor((cam.y + viewH / zoom) / TILE));

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const i = ty * W + tx;
      const tile = tileOf(i);
      if (tile <= 0) continue;
      const sx = (tile % 40) * TILE;
      const sy = Math.floor(tile / 40) * TILE;
      const dx = (tx * TILE - cam.x) * zoom;
      const dy = (ty * TILE - cam.y) * zoom;
      ctx.drawImage(atlas, sx, sy, TILE, TILE, dx, dy, step, step);
    }
  }
}

