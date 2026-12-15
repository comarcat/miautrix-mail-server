/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { execSync } from 'node:child_process';

const buildId = process.env.VITE_BUILD_ID ?? (() => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
})();

export default defineConfig({
  base: process.env.WEBMAIL_BASE_PATH ?? "/",
  plugins: [react(), tailwindcss()],
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
  },
});
