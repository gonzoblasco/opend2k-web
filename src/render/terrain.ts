import type { ParsedMap } from "../formats/map";
import type { TileAtr } from "../formats/tileatr";
import { TILE, type Camera } from "./camera";

/**
 * Draws the classic 2D terrain: a square grid of 32-px cells, cell (tx,ty) at
 * (tx*32, ty*32), mirroring OpenD2K's map_renderer.cpp (955-972).
 *
 * A Dune 2000 .MAP stores ground and object/overlay tiles in ONE grid. Measured
 * on real maps: tiles TILEATR does not flag as terrain are still mostly real
 * images (1039 of 1058 cells on 6PLAY4), and no terrain-flagged tile is black.
 * So we draw every tile as stored, EXCEPT tiles that are essentially black
 * (0x0000 RGB555) — those are "outside map"/overlay holes with no picture of
 * their own; they borrow the nearest non-black tile so the ground stays
 * continuous instead of showing a black square. Splitting real ground/object
 * layers is M2 work.
 *
 * `isBlank(tile)`: caller-provided test (e.g. "frame is >90% black").
 */
export function drawTerrain(
  ctx: CanvasRenderingContext2D,
  map: ParsedMap,
  atlas: CanvasImageSource,
  cam: Camera,
  viewW: number,
  viewH: number,
  isBlank?: (tile: number) => boolean,
  atr?: TileAtr,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#101014";
  ctx.fillRect(0, 0, viewW, viewH);

  const zoom = cam.zoom;
  const step = TILE * zoom;
  const W = map.width;
  const H = map.height;

  const tileOf = (i: number): number => map.tiles[i] & 0x0fff;

  // Blank cells borrow a neighbour's tile (BFS outwards), cached per (map, atr).
  const cache = getFillCache(map, atr, tileOf, isBlank);

  const startTx = Math.max(0, Math.floor(cam.x / TILE));
  const startTy = Math.max(0, Math.floor(cam.y / TILE));
  const endTx = Math.min(W - 1, Math.floor((cam.x + viewW / zoom) / TILE));
  const endTy = Math.min(H - 1, Math.floor((cam.y + viewH / zoom) / TILE));

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const i = ty * W + tx;
      let tile = tileOf(i);
      if (isBlank && isBlank(tile) && cache) tile = cache[i];
      if (tile <= 0) continue;
      const sx = (tile % 40) * TILE;
      const sy = Math.floor(tile / 40) * TILE;
      const dx = (tx * TILE - cam.x) * zoom;
      const dy = (ty * TILE - cam.y) * zoom;
      ctx.drawImage(atlas, sx, sy, TILE, TILE, dx, dy, step, step);
    }
  }
}

const CACHE_KEY = Symbol.for("opend2k.fillCache");
type WithCache = ParsedMap & { [CACHE_KEY]?: Map<string, Int32Array> };

/** For every blank cell, the tile of the nearest non-blank cell (8-neighbour BFS). */
function getFillCache(
  map: ParsedMap,
  atr: TileAtr | undefined,
  tileOf: (i: number) => number,
  isBlank?: (t: number) => boolean,
): Int32Array | null {
  if (!isBlank) return null;
  const m = map as WithCache;
  m[CACHE_KEY] ??= new Map();
  const key = String(atr?.hash ?? "0");
  const hit = m[CACHE_KEY]!.get(key);
  if (hit) return hit;

  const W = map.width;
  const H = map.height;
  const n = W * H;
  const out = new Int32Array(n);
  const dist = new Int32Array(n).fill(-1);
  const q: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = tileOf(i);
    if (t > 0 && !isBlank(t)) { out[i] = t; dist[i] = 0; q.push(i); }
  }
  const NB = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
  let head = 0;
  while (head < q.length) {
    const i = q[head++];
    const x = i % W;
    const d = dist[i];
    for (const off of NB) {
      const j = i + off;
      if (j < 0 || j >= n) continue;
      if (Math.abs((j % W) - x) > 1) continue; // no row wrap
      if (dist[j] !== -1) continue;
      dist[j] = d + 1;
      out[j] = out[i];
      q.push(j);
    }
  }
  m[CACHE_KEY]!.set(key, out);
  return out;
}
