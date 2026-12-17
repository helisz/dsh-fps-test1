import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base keeps the static build portable: GitHub Pages subpath, local preview, or any host.
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    // three.js + React are intentionally shipped as one self-contained game floor.
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        muzzleFlashPreview: resolve(__dirname, 'muzzle-flash-preview.html'),
        throwablesPreview: resolve(__dirname, 'throwables-preview.html'),
      },
    },
  },
});
