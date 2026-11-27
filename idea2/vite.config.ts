import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';

// idea2 runs on its own port; idea3 uses 5174 (see ../.claude/launch.json).
export default defineConfig({
  plugins: [svelte()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'), // agreements
        godine: resolve(import.meta.dirname, 'godine.html'), // mobilities per year 2021–2024
      },
    },
  },
});
