import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';

let buildId = 'dev';
try {
  buildId = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    encoding: 'utf8',
  }).trim();
} catch {
  // Source archives and builds without git metadata use the dev identifier.
}

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});
