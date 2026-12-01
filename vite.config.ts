import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import gamedataPlugin from './server/gamedata';

export default defineConfig({
  plugins: [tsconfigPaths(), gamedataPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
