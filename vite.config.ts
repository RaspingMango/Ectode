import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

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
  const base = normalizeViteBasePath(process.env.VITE_BASE_PATH);

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        manifest: {
          id: base,
          name: 'Ectode',
          short_name: 'Ectode',
          description:
            'Mobile utility for scanning QR codes and barcodes from camera, screen, or images, reconstructing them cleanly, generating custom codes, and organizing into folders.',
          theme_color: '#131316',
          background_color: '#121316',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            {
              src: `${base}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Scanner',
              short_name: 'Scanner',
              description: 'Open QR & barcode scanner',
              url: `${base}?tab=scanner`,
              icons: [
                {
                  src: `${base}pwa-192x192.png`,
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
            {
              name: 'Gallery',
              short_name: 'Gallery',
              description: 'Open saved codes',
              url: `${base}?tab=gallery`,
              icons: [
                {
                  src: `${base}pwa-192x192.png`,
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
            {
              name: 'Create',
              short_name: 'Create',
              description: 'Create QR or barcode',
              url: `${base}?tab=generator`,
              icons: [
                {
                  src: `${base}pwa-192x192.png`,
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**'],
          navigateFallback: `${base}index.html`,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      stripAiStudioPublicAssets(),
    ],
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
