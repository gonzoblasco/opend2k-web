import { readFileSync, statSync, readdirSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import type { Connect } from 'vite';

/**
 * Vite dev-server plugin that exposes the player's local Dune 2000 data folder
 * (OPEND2K_DATA) read-only under /gamedata, on 127.0.0.1 only.
 *
 * Security: the raw request URL is decoded and inspected BEFORE any URL
 * normalisation, because `new URL().pathname` collapses "%2e%2e/.." into an
 * already-resolved path and would hide traversal attempts. Any `..` segment,
 * backslash, or resolved path outside the data root is rejected with 400.
 */
export default function gamedataPlugin() {
  return {
    name: 'gamedata-plugin',
    configureServer(server: Connect.Server) {
      const dataRoot = process.env.OPEND2K_DATA;
      if (!dataRoot) {
        console.warn('OPEND2K_DATA not set, gamedata endpoint will be unavailable');
        return;
      }
      const root = resolve(dataRoot);

      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '';
        // Only handle our mount; everything else falls through to Vite.
        if (rawUrl !== '/gamedata' && !rawUrl.startsWith('/gamedata/')) {
          return next();
        }

        const queryIdx = rawUrl.indexOf('?');
        const rawPath = (queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl).slice(
          '/gamedata'.length,
        );

        let decoded: string;
        try {
          decoded = decodeURIComponent(rawPath);
        } catch {
          res.statusCode = 400;
          res.end('Invalid path');
          return;
        }

        // Reject traversal before it can be normalised away.
        const segments = decoded.split(/[\\/]+/);
        if (segments.some((s) => s === '..')) {
          res.statusCode = 400;
          res.end('Invalid path');
          return;
        }

        const clean = decoded.replace(/^\/+/, '');

        // Never let the browser cache game data: a stale entry can serve the
        // wrong file's bytes (a .MIS instead of a .MAP, etc.).
        res.setHeader('Cache-Control', 'no-store');

        if (clean === 'manifest.json') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(generateManifest(root)));
          return;
        }

        const filePath = resolve(root, clean);
        const rel = relative(root, filePath);
        if (rel === '..' || rel.startsWith('..' + sep) || rel.startsWith('../')) {
          res.statusCode = 400;
          res.end('Invalid path');
          return;
        }

        try {
          const stat = statSync(filePath);
          if (stat.isDirectory()) {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(readdirSync(filePath)));
          } else {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.end(readFileSync(filePath));
          }
        } catch {
          res.statusCode = 404;
          res.end('Not found');
        }
      });
    },
  };
}

/** Manifest of the files needed by the browser, with their real byte sizes. */
function generateManifest(root: string): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (rel: string) => {
    try {
      out[rel] = statSync(resolve(root, rel)).size;
    } catch {
      /* missing files are simply absent from the manifest */
    }
  };
  try {
    for (const f of readdirSync(root)) {
      if (f.endsWith('.R16')) add(f);
    }
  } catch {
    /* ignore */
  }
  add('maps/0PLAY0.MAP');
  add('bin/TILEDATA.BIN');
  return out;
}
