# OpenD2K Web

A local web implementation of the OpenD2K engine (Dune 2000) rendered in TypeScript. It loads game data from a user‑specified directory via a read‑only Vite dev‑server plugin.

## Setup

```sh
export OPEND2K_DATA="/path/to/OpenD2K/Data"
cd projects/opend2k-web
npm install
npm run dev
```

Visit `http://127.0.0.1:5173`.

## Attribution

- This project is a re‑implementation/port based on the **OpenD2K** codebase: https://github.com/OpenD2K/opend2k
- The original game *Dune 2000* is an intellectual property of Electronic Arts / Westwood Studios and is **not** included in this repository.
- Game data files are expected to be provided by the user from their own copy of Dune 2000; this project does **not** distribute any proprietary assets.
- The code is released under the GNU GPL v3 (or later) license.
