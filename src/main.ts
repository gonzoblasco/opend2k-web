import { parseMap, splitLayers } from "./formats/map";
import { parseR16 } from "./formats/r16";
import { buildTilesetAtlas } from "./render/tileset";
import { drawTerrain } from "./render/terrain";
import { parseTiledata } from "./formats/tiledata";
import { TileAtr } from "./formats/tileatr";
import { buildEntities, drawEntities } from "./sim/entities";
import { parseTemplates, computeImageIndexes, unitFrameFor, buildingFrameFor, buildingHouseVersion, type Templates, type ArtIndexes } from "./formats/templates";
import { parseColours } from "./formats/colours";
import { SpriteAtlas } from "./render/sprites";
import { painterOrder, isVisible } from "./render/scene";
import { World } from "./sim/world";
import { runTicks } from "./sim/loop";
import { clampCamera, type Camera } from "./render/camera";

const params = new URLSearchParams(location.search);
const MAP_PATH = params.get("map") ?? "Missions/A1V1.MAP";
const TILESET = params.get("tileset") ?? "BLOXTREE.R16";
// TILEATR must match the mission's tileset (from the .MIS): BLOXBGBS -> 3, BLOXTREE -> 1.
const TILEATR = params.get("tileatr") ?? (/BLOXBGBS/i.test(TILESET) ? "3" : "1");

async function fetchBytes(rel: string): Promise<Uint8Array> {
  // Cache-buster: the game data never changes while dev'ing, but a stale
  // 304/disk cache can serve a different file's bytes. Always go to network.
  const url = `/gamedata/${rel}?t=${Date.now()}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET /gamedata/${rel} -> ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Fetch a .MAP and fail with a clear message if it is not one. */
async function fetchMap(rel: string): Promise<Uint8Array> {
  const bytes = await fetchBytes(rel);
  // Vite's SPA fallback returns index.html (200) for unknown paths, typically
  // because OPEND2K_DATA was not exported when the dev server started.
  const head = new TextDecoder().decode(bytes.subarray(0, 15)).trimStart().toLowerCase();
  if (head.startsWith("<!doctype") || head.startsWith("<html")) {
    throw new Error(
      "Server returned HTML instead of game data. The dev server probably started WITHOUT OPEND2K_DATA." +
      " Stop it, run `export OPEND2K_DATA=\"/path/to/Dune 2000/data\"` and `npm run dev` again.",
    );
  }
  if (!/\.map$/i.test(rel)) {
    throw new Error(`?map=${rel} is not a .MAP file. Use e.g. ?map=Missions/A1V1.MAP or ?map=maps/6PLAY4.MAP`);
  }
  if (bytes.length < 4) throw new Error(`?map=${rel} is too small (${bytes.length} bytes) to be a .MAP`);
  const w = bytes[0] | (bytes[1] << 8);
  const h = bytes[2] | (bytes[3] << 8);
  const expected = 4 + 4 * w * h;
  if (w === 0 || h === 0 || expected !== bytes.length) {
    throw new Error(
      `?map=${rel} is not a valid .MAP (header says ${w}x${h} -> ${expected} bytes, file is ${bytes.length}). ` +
      `Pick a real map: Missions/A1V1.MAP or maps/6PLAY4.MAP (the .MIS file next to a map is not a map).`,
    );
  }
  return bytes;
}

/** Draw the object layer in painter order, anchored by each frame's (xoff,yoff). */
function drawScene(
  ctx: CanvasRenderingContext2D,
  entities: import("./formats/tiledata").Entity[],
  cam: import("./render/camera").Camera,
  viewW: number,
  viewH: number,
  atlas: SpriteAtlas,
  frameFor: (kind: string, group: number, side: number) => number,
  frames: import("./formats/r16").R16Frame[],
  templates: Templates,
): void {
  const TILE = 32;
  const drawables = entities.map((e, i) => ({ kind: e.kind, tx: e.tx, ty: e.ty, index: i, e }));
  for (const d of painterOrder(drawables)) {
    const e = d.e;
    const frame = frameFor(e.kind, e.type, e.side);
    if (frame < 0) continue;
    const f = frames[frame];
    if (!f) continue;
    const spr = atlas.sprite(frame, e.side & 7);
    if (!spr) continue;
    // Anchor like the engine (map_renderer.cpp:1949, blitUnit:1061-1074):
    //   building: anchorY = ty*32 + template.artHeight; screen top = anchor - frame.y
    //   unit:     anchor at cell centre; sprite centred on it
    let worldX: number;
    let worldY: number;
    if (e.kind === "building") {
      const tpl = buildingHouseVersion(templates, e.type, e.side & 7);
      const artH = tpl >= 0 ? templates.buildings[tpl].artHeight : 0;
      const anchorX = e.tx * TILE;
      const anchorY = e.ty * TILE + artH;
      worldX = anchorX - f.xoff;
      worldY = anchorY - f.yoff;
    } else {
      worldX = e.tx * TILE + TILE / 2 - spr.width / 2;
      worldY = e.ty * TILE + TILE / 2 - spr.height / 2;
    }
    // Uniform engine scale (map_renderer.cpp:1049 blit / :945 terrain): same zoom for
    // position and size, matching the terrain. No extra multiplier.
    const scale = cam.zoom;
    const sxp = (worldX - cam.x) * scale;
    const syp = (worldY - cam.y) * scale;
    if (!isVisible(worldX, worldY, spr.width, spr.height, cam.x, cam.y, viewW, viewH, scale)) continue;
    ctx.drawImage(spr, sxp, syp, spr.width * scale, spr.height * scale);
  }
}

async function main(): Promise<void> {
  const hud = document.getElementById("hud") as HTMLDivElement;

  const canvas = document.createElement("canvas");
  canvas.id = "game";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");

  const resize = () => {
    canvas.width = Math.floor(window.innerWidth);
    canvas.height = Math.floor(window.innerHeight);
  };
  resize();
  window.addEventListener("resize", resize);

  hud.textContent = `loading ${MAP_PATH} + ${TILESET}…`;

  const [mapBuf, tsBuf] = await Promise.all([fetchMap(MAP_PATH), fetchBytes(TILESET)]);
  const mapAb = new ArrayBuffer(mapBuf.byteLength);
  new Uint8Array(mapAb).set(mapBuf);
  const map = parseMap(mapAb, { allowTrailingBytes: true });
  const layers = splitLayers(map);
  const frames = parseR16(tsBuf);
  let atr: TileAtr | undefined;
  try {
    atr = TileAtr.parse(await fetchBytes(`bin/TILEATR${TILEATR}.BIN`));
  } catch {
    atr = undefined; // no table: tiles drawn exactly as stored
  }
  // A tile is "blank" (no picture of its own: outside-map / overlay hole) when
  // its 16bpp frame is almost entirely transparent-black (0x0000).
  const blank = new Uint8Array(frames.length);
  frames.forEach((f, i) => {
    if (f.type !== 1 || f.bpp !== 16) return;
    const p = f.pixels as Uint16Array;
    let z = 0;
    for (let j = 0; j < p.length; j++) if (p[j] === 0) z++;
    if (z / p.length > 0.9) blank[i] = 1;
  });
  const isBlank = (t: number) => t < blank.length && blank[t] === 1;

  const atlas = buildTilesetAtlas(frames, atr);
  const groundMap = { width: map.width, height: map.height, tiles: layers.ground, specials: map.specials };

  const tdBuf = await fetchBytes("bin/TILEDATA.BIN");
  const table = parseTiledata(tdBuf);
  const entities = buildEntities(map, table);

  // M2 art: real sprites from DATA.R16 + Templates.bin + COLOURS.BIN.
  let spriteAtlas: SpriteAtlas | null = null;
  let templates: Templates | null = null;
  let artIndexes: ArtIndexes | null = null;
  let artFrames: import("./formats/r16").R16Frame[] | null = null;
  try {
    const [dataBuf, tplBuf, colBuf] = await Promise.all([
      fetchBytes("DATA.R16"),
      fetchBytes("bin/Templates.bin"),
      fetchBytes("bin/COLOURS.BIN"),
    ]);
    templates = parseTemplates(tplBuf);
    artIndexes = computeImageIndexes(templates);
    const ramps = parseColours(colBuf);
    artFrames = parseR16(dataBuf);
    spriteAtlas = new SpriteAtlas(artFrames, ramps);
  } catch (e) {
    console.warn("art unavailable, falling back to markers:", e);
  }

  /** Resolve the DATA.R16 frame for an entity (unit or building), or -1. */
  const frameFor = (kind: string, group: number, side: number): number => {
    if (!templates || !artIndexes) return -1;
    const house = side & 7;
    if (kind === "unit") return unitFrameFor(templates, artIndexes, group, house);
    if (kind === "building") return buildingFrameFor(templates, artIndexes, group, house, isBlank);
    return -1;
  };

  // Browser hash mode: same input as the Node CLI must print the same hash.
  if (params.has("hash")) {
    const ticks = Number(params.get("ticks") ?? "600");
    const seed = Number(params.get("seed") ?? "1");
    const world = new World(seed);
    for (const e of entities) world.addAtCell(e.side, e.type, e.tx, e.ty);
    runTicks(world, ticks, []);
    const hash = await world.stateHash();
    hud.textContent = `HASH ${hash}`;
    document.title = `HASH ${hash}`;
    return;
  }

  let cam: Camera = { x: 0, y: 0, zoom: 1 };
  let camCentered = false;

  // Optional benchmark: ?bench=300 draws N frames and reports ms/frame.
  if (params.has("bench")) {
    const n = Number(params.get("bench")) || 300;
    drawTerrain(ctx, groundMap, atlas, cam, canvas.width, canvas.height); // warmup
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      cam.x = (i % 2) * 16;
      drawTerrain(ctx, groundMap, atlas, cam, canvas.width, canvas.height);
    }
    const ms = (performance.now() - t0) / n;
    document.title = `BENCH_MS=${ms.toFixed(4)} N=${n}`;
    hud.textContent = `bench ${n} frames: ${ms.toFixed(3)} ms/frame (${(1000 / ms).toFixed(0)} fps) — ${map.width}x${map.height}`;
    return;
  }

  // --- input: drag to pan, wheel to integer zoom ---
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener("mousedown", (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener("mouseup", () => { dragging = false; });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    cam.x -= (e.clientX - lastX) / cam.zoom;
    cam.y -= (e.clientY - lastY) / cam.zoom;
    lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const before = cam.zoom;
    cam.zoom = Math.min(4, Math.max(1, cam.zoom + (e.deltaY < 0 ? 1 : -1)));
    if (cam.zoom !== before) {
      // keep the cursor anchored on the same world point
      const wx = cam.x + e.clientX / before;
      const wy = cam.y + e.clientY / before;
      cam.x = wx - e.clientX / cam.zoom;
      cam.y = wy - e.clientY / cam.zoom;
    }
  }, { passive: false });
  canvas.addEventListener("keydown", () => {});

  // --- render loop (independent of any simulation tick) ---
  let framesDrawn = 0;
  let lastFpsT = performance.now();
  const render = () => {
    // Frame the action once: centre on the mean of entity positions.
    if (!camCentered && entities.length > 0) {
      let sx = 0, sy = 0;
      for (const e of entities) { sx += (e.tx + 0.5) * 32; sy += (e.ty + 0.5) * 32; }
      cam.x = sx / entities.length - canvas.width / 2 / cam.zoom;
      cam.y = sy / entities.length - canvas.height / 2 / cam.zoom;
      camCentered = true;
    }
    cam = clampCamera(cam, map, canvas.width, canvas.height);
    drawTerrain(ctx, groundMap, atlas, cam, canvas.width, canvas.height);
    if (spriteAtlas && templates && artFrames) {
      drawScene(ctx, entities, cam, canvas.width, canvas.height, spriteAtlas, frameFor, artFrames, templates);
    } else {
      drawEntities(ctx, entities, cam, canvas.width, canvas.height);
    }

    framesDrawn++;
    const now = performance.now();
    if (now - lastFpsT >= 500) {
      const fps = (framesDrawn * 1000) / (now - lastFpsT);
      hud.textContent =
        `${map.width}×${map.height} · ${entities.length} ent · zoom ${cam.zoom}× · ${fps.toFixed(0)} fps · drag=pan wheel=zoom`;
      framesDrawn = 0;
      lastFpsT = now;
    }
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
}

if (params.has("bench")) {
  // Top-level await: in bench mode, block the load event until the real-time
  // measurement finishes, so headless Chrome can read the result.
  await main();
} else {
  main().catch((err) => {
    const hud = document.getElementById("hud");
    if (hud) hud.textContent = `ERROR: ${String(err?.message ?? err)}`;
    console.error(err);
  });
}
