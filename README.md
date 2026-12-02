# OpenD2K Web

A **local, TypeScript** study re-implementation of the [OpenD2K](https://github.com/OpenD2K/opend2k)
engine (a faithful rebuild of *Dune 2000*). It loads the player's own game data
through a read-only local dev-server and draws the classic 2D terrain plus the
entities placed on the map. This is the **M2 milestone**: real unit and building
sprites from the player's own data, drawn in a three-layer scene — still not a
playable game (see *Scope* below).

## Requirements

- Node.js 20+ and npm
- **Your own copy of Dune 2000.** No game data is included. The free
  [Gruntmods Edition](https://gruntmods.com) installer works: run
  [OpenD2K](https://github.com/OpenD2K/opend2k) once (or unpack it) so a
  `Dune 2000/data` folder exists with `.MAP`, `BLOX*.R16` and `bin/TILEDATA.BIN`.

## Setup

```sh
git clone https://github.com/gonzoblasco/opend2k-web.git
cd opend2k-web
npm install

# On macOS with OpenD2K installed, this uses the default data path automatically:
npm run dev:data    # http://127.0.0.1:5173

# Elsewhere, point at YOUR unpacked game data (never committed):
export OPEND2K_DATA="/path/to/Dune 2000/data"
npm run dev
```

> If the page says **“Server returned HTML instead of game data”**, the dev server
> was started without `OPEND2K_DATA`. Stop it, export the variable (or use
> `npm run dev:data`) and start again — without it, Vite serves `index.html` for
> every `/gamedata/...` path.

Choose a map and its tileset with query params (defaults: `Missions/A1V1.MAP` + `BLOXTREE.R16`):

```
http://127.0.0.1:5173/?map=maps/6PLAY4.MAP&tileset=BLOXBGBS.R16
```

**Controls:** drag = pan, wheel = integer zoom (1×–4×).

## Deterministic core

```sh
# Canonical SHA-256 state hash (same value in Node and the browser):
npm run sim:hash -- --map maps/6PLAY4.MAP --ticks 600 --seed 1
```

- Fixed 25 Hz tick (40 ms), integer milliseconds, no floats in the advance.
- RNG replicates MSVC `rand()` (`seed*0x343FD + 0x269EC3`), seed 1 → `41, 18467, …`.
- World positions in 16.16 fixed point (`0x10000` = 1 px).
- `stateHash()` = SHA-256 over a canonical buffer; Node and browser agree.

## Gate checks (M2 debt + M3)

```sh
OPEND2K_DATA="…" npm run gate:check -- --baseline-file gate/baseline-m2.json
```

Prints, per entity: the resolved DATA.R16 frame, its native size, the sprite/tile
ratio and the house-colour pixel count — the numbers that caught four real
rendering defects in M2 that screenshots did not. Exit `3` means *could not
measure*, never a pass. Details and the M3 checklist: `docs/GATE-M3.md`.

## Scope — what M2 does and does NOT do

**Does (M2 exit criteria, all verified):**
- Loads a real `.MAP` (validated against `docs/formats.md`) and a real `.R16` tileset.
- Draws the classic square 32-px grid terrain in Canvas2D with culling and pan/zoom
  (the renderer is *not* isometric; the iso feel comes from the art).
- Parses `bin/Templates.bin` (unit/building templates, art tables, house versions) exactly
  as `src/formats/templates.cpp` does — cumulative art offsets, not index tables.
- Draws real unit and building sprites from `DATA.R16`, recolouring house shades
  (palette indices 240-255) with `bin/COLOURS.BIN`; index 0 transparent, index 1 shadow.
- Three-layer scene: ground (concrete-aware), then entities in painter order
  (row, column, buildings before units on a tied cell) with the engine's `artHeight`
  anchor and full-rect culling.
- Runs a deterministic fixed-tick clock and a reproducible state hash (Node == browser).

**Does NOT (planned for M3+):**
- No animations: only each entity's rest frame is drawn (no walk/attack/build frames).
- No gameplay: no movement, pathfinding, combat, economy, production or AI.
- No 3D. Spice tiles are not selected yet: `splitLayers` computes the spice layer but the
  renderer draws the ground tile, so spice-heavy maps look like plain sand (M3 debt).
- House defaults to the entity's side: `.MIS` files are not read yet, so campaign house
  assignment is unverified. Worms (`unitArt = -1`, no rest frame) are skipped.
- On maps smaller than the viewport the initial camera is clamped to the edge (M3).

## How to see M2

```bash
# point OPEND2K_DATA at your Dune 2000 `data` folder (or copy .env.example)
export OPEND2K_DATA="$HOME/Library/Application Support/OpenD2K/Dune 2000/GameData/<mod>/Dune 2000/data"
npm run dev:data
```

Then open:

- `http://127.0.0.1:5173/?map=Missions/A1V1.MAP&tileset=BLOXTREE.R16` — a campaign
  map with an Atreides Construction Yard and infantry.
- `http://127.0.0.1:5173/?map=maps/6PLAY4.MAP&tileset=BLOXTREE.R16` — a skirmish map.

Drag to pan, wheel to zoom (1×–4×). The camera starts centred on the map's entities.
The HUD shows map size, entity count and zoom. `?hash=1&map=...&ticks=600&seed=1` prints a
deterministic state hash that matches the Node CLI (`npm run sim:hash`).

## Attribution & license

- Re-implementation/port based on the **OpenD2K** codebase: https://github.com/OpenD2K/opend2k
- *Dune 2000* is the intellectual property of **Electronic Arts / Westwood Studios** and is
  **not** included here. Game data is provided by the user from their own copy.
- This repository contains no proprietary game assets (`*.R16`, `*.R8`, `*.MAP`, `*.MIS`, `*.BIN`
  are git-ignored).
- Code licensed under **GPL-3.0-or-later** (see `LICENSE`).
