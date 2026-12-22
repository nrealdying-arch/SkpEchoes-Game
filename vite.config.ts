import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Lets the game skip models that do not exist yet instead of requesting them and getting a 404.
// Restart the dev server after adding a .glb.
const enemyDir = fileURLToPath(new URL('./public/assets/enemies', import.meta.url));
const enemyModelFiles = existsSync(enemyDir) ? readdirSync(enemyDir).filter((f) => f.endsWith('.glb')) : [];

export default defineConfig({
  base: '/SkpEchoes-Game/',
  define: {
    __ENEMY_MODEL_FILES__: JSON.stringify(enemyModelFiles)
  },
  server: {
    port: 5173,
    open: false
  },
  build: {
    target: 'es2022',
    outDir: 'dist'
  }
});
