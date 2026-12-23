import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade: läuft unter jedem Repository-Namen und in jedem Unterordner.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
