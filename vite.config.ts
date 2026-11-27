import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { assertProductionSafe } from './scripts/build-guard.ts';

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  assertProductionSafe({ command, mode, env });

  const forceLocalDataMode =
    command === 'serve' && (mode === 'devlocal' || env['VITE_DATA_MODE'] === 'local');

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': resolvePath('./src'),
        '@shared': resolvePath('./supabase/functions/_shared'),
      },
    },
    define: forceLocalDataMode
      ? { 'import.meta.env.VITE_DATA_MODE': JSON.stringify('local') }
      : undefined,
    build: {
      sourcemap: false,
      target: 'es2023',
    },
    server: {
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 4173,
      strictPort: true,
    },
  };
});
