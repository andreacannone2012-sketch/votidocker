import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_CONFIG } from '../shared/config';

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:3000' } },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-192-maskable.png', 'icons/icon-512-maskable.png', 'icons/icon-192-monochrome.png', 'icons/icon-512-monochrome.png'],
    manifest: {
      name: `${APP_CONFIG.name} – ${APP_CONFIG.tagline}`,
      short_name: APP_CONFIG.name,
      description: APP_CONFIG.description,
      id: '/', theme_color: '#14130f', background_color: '#14130f', display: 'standalone', orientation: 'portrait',
      lang: 'it', start_url: '/',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: '/icons/icon-192-monochrome.png', sizes: '192x192', type: 'image/png', purpose: 'monochrome' },
        { src: '/icons/icon-512-monochrome.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' }
      ]
    },
    workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] }
  })]
});
