# OpenD2K Web

A **local, TypeScript** study re-implementation of the [OpenD2K](https://github.com/OpenD2K/opend2k)
engine (a faithful rebuild of *Dune 2000*). It loads the player's own game data
through a read-only local dev-server and draws the classic 2D terrain plus the
entities placed on the map. This is the **M1 milestone**: a visible, deterministic
foundation — not a playable game (see *Scope* below).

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

## Scope — what M1 does and does NOT do

**Does (M1 exit criteria, all verified):**
- Loads a real `.MAP` (validated against `docs/formats.md`) and a real `.R16` tileset.
- Draws the classic square 32-px grid terrain in Canvas2D with culling and pan/zoom
  (the renderer is *not* isometric; the iso feel comes from the art).
- Places the map's `special`-layer entities (via `TILEDATA.BIN`) as coloured band markers.
- Runs a deterministic fixed-tick clock and a reproducible state hash (Node == browser).

**Does NOT (planned for M2+):**
- No real unit/building sprites (need `Templates.bin`); entities are markers.
- No gameplay: no movement, pathfinding, combat, economy, production or AI.
- No 3D. Unknown/unmodelled tiles may render as transparent or mis-indexed.
- `.MAP` parsing currently requires an exact file size; some community maps carry
  trailing bytes and will be rejected (1 of 43 maps in a sample) — hardening planned.

## Attribution & license

- Re-implementation/port based on the **OpenD2K** codebase: https://github.com/OpenD2K/opend2k
- *Dune 2000* is the intellectual property of **Electronic Arts / Westwood Studios** and is
  **not** included here. Game data is provided by the user from their own copy.
- This repository contains no proprietary game assets (`*.R16`, `*.R8`, `*.MAP`, `*.MIS`, `*.BIN`
  are git-ignored).
- Code licensed under **GPL-3.0-or-later** (see `LICENSE`).
