# ADR 0001 – Data loading strategy

## Context

We need to serve game assets located in a directory pointed to by the environment variable `OPEND2K_DATA`. Two approaches were considered:

1. **File System Access API (FSA)** – Browser‑side API that lets a web app request read access to a user‑selected folder.
2. **Dev‑server proxy** – A Vite dev‑server plugin that reads files from the filesystem on the server side and exposes them under `/gamedata`.

## Decision

We chose **Dev‑server proxy**.

## Rationale

* **Persistence** – FSA requires a user gesture each session and stores handles in IndexedDB, which is not reliable for a deterministic build environment.
* **Simplicity** – The proxy works with any browser without extra permissions and integrates with Vite’s middleware.
* **Security** – Server‑side control allows strict validation of paths, preventing directory traversal.
* **Performance** – Reads are performed by Node.js, avoiding the overhead of repeatedly requesting handles from the browser.

## Consequences

* The server must enforce path sanitisation (reject `..`).
* Clients cannot directly access local files without the server.
