import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': resolvePath('./src'),
      '@shared': resolvePath('./supabase/functions/_shared'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/unit/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'supabase/**/*.test.ts', 'tests/unit/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'tests/e2e'],
    testTimeout: 30_000,
    css: false,
  },
});
