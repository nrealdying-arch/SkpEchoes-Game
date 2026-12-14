import { defineConfig } from 'vite';

export default defineConfig({
  base: '/SkpEchoes-Game/',
  server: {
    port: 5173,
    open: false
  },
  build: {
    target: 'es2022',
    outDir: 'dist'
  }
});
