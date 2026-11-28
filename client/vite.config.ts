import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_CONFIG } from '../shared/config';

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:3000' } },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
    manifest: {
      name: `${APP_CONFIG.name} – ${APP_CONFIG.tagline}`,
      short_name: APP_CONFIG.name,
      description: APP_CONFIG.description,
      theme_color: '#F36B5D', background_color: '#f7f4f1', display: 'standalone',
      lang: 'it', start_url: '/',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any maskable' }
      ]
    },
    workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] }
  })]
});
