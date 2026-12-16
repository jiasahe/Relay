import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // dev: the live API runs separately (npm run server) and is proxied here
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
  preview: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
  build: { target: 'es2022', sourcemap: false },
  test: {
    projects: [
      { extends: true, test: { name: 'engine', include: ['tests/engine/**/*.test.ts'], environment: 'node' } },
      { extends: true, test: { name: 'server', include: ['tests/server/**/*.test.ts'], environment: 'node' } },
      { extends: true, test: { name: 'ui', include: ['tests/ui/**/*.test.tsx'], environment: 'jsdom' } },
    ],
  },
});
