import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Static build: everything runs in the browser, so it can be served from GitHub Pages under any path.
// The service worker precaches the whole app, so after the first visit it opens without internet.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Doc Atlas',
        short_name: 'Doc Atlas',
        description: 'Documentation viewer for Discovery & Architecture. Reads your folders locally, never uploads them.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#09090b',
        theme_color: '#7c3aed',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Mermaid and its diagram chunks are large; all of them must be available offline
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // control the first visit right away, so going offline without reloading still works
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
