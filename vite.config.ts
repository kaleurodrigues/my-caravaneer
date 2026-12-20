/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' permite publicar no GitHub Pages em qualquer subpasta.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // Dentro do Docker, pastas montadas do Windows não avisam mudanças; usa polling.
    watch: process.env.CHOKIDAR_USEPOLLING ? { usePolling: true, interval: 300 } : undefined,
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
