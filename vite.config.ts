import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function stripAiStudioPublicAssets(): Plugin {
  return {
    name: 'strip-aistudio-public-assets',
    apply: 'build',
    closeBundle() {
      const leakedDir = path.resolve(__dirname, 'dist', 'assets', 'aistudio');
      if (fs.existsSync(leakedDir)) {
        fs.rmSync(leakedDir, { recursive: true, force: true });
      }
    },
  };
}

function normalizeViteBasePath(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export default defineConfig(() => {
  return {
    base: normalizeViteBasePath(process.env.VITE_BASE_PATH),
    plugins: [react(), tailwindcss(), stripAiStudioPublicAssets()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
