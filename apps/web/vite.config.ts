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
      manifest: { name: 'Vyapaar Mitra', short_name: 'Mitra', theme_color: '#ea580c', background_color: '#fff7ed', display: 'standalone', icons: [] },
    }),
  ],
  server: { proxy: { '/api': 'http://localhost:8787', '/k': 'http://localhost:8787' } },
});
