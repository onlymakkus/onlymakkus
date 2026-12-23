import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade: läuft unter jedem Repository-Namen und in jedem Unterordner.
  base: './',
  // Spotify erlaubt als lokale Redirect URI nur 127.0.0.1, nicht localhost.
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { target: 'es2022' },
});
