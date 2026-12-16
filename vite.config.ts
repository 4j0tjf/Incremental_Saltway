/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// Relative base so the built game runs from any folder or static host.
// In development the login API goes to the server PC script (npm run server, port 8080).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://localhost:8080' } },
  preview: { proxy: { '/api': 'http://localhost:8080' } },
  test: { include: ['tests/**/*.test.ts'] },
});
