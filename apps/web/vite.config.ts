// OWNER: Tirth (apps/web)
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Vyapaar Mitra',
        short_name: 'Mitra',
        description: 'Voice-first AI munim for kirana shops',
        theme_color: '#FEFFFC',
        background_color: '#FEFFFC',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/k\//],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) => request.headers.has('authorization') && url.pathname.startsWith('/api/data/'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ request, url }) => request.method === 'GET' && url.pathname.startsWith('/api/data/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'vyapaar-api-data',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': process.env.VITE_API_PROXY || 'http://localhost:8787',
      '/k': process.env.VITE_API_PROXY || 'http://localhost:8787',
    },
  },
});
