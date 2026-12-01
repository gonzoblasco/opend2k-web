/** Simple 2D camera: top-left world offset (px) + integer zoom. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export const TILE = 32;

export function worldSize(map: { width: number; height: number }, cam: Camera) {
  return { w: map.width * TILE * cam.zoom, h: map.height * TILE * cam.zoom };
}

/** Keep the camera inside the map (unless the map is smaller than the view). */
export function clampCamera(cam: Camera, map: { width: number; height: number }, viewW: number, viewH: number): Camera {
  const worldW = map.width * TILE;
  const worldH = map.height * TILE;
  const viewWorldW = viewW / cam.zoom;
  const viewWorldH = viewH / cam.zoom;
  const maxX = Math.max(0, worldW - viewWorldW);
  const maxY = Math.max(0, worldH - viewWorldH);
  return {
    zoom: cam.zoom,
    x: Math.min(maxX, Math.max(0, cam.x)),
    y: Math.min(maxY, Math.max(0, cam.y)),
  };
}
