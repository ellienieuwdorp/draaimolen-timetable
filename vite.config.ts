import { defineConfig, type Plugin } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Analytics snippet in index.html, kept or removed at build time. With VITE_UMAMI_WEBSITE_ID set the placeholder becomes
 * that id; without it the whole marked block goes, so dev servers and Playwright runs load no third-party script.
 */
function umamiSnippet(): Plugin {
  const BLOCK = /[ \t]*<!-- umami:start -->[\s\S]*?<!-- umami:end -->\n?/
  let websiteId = ''
  return {
    name: 'umami-snippet',
    configResolved(config) {
      websiteId = (config.env.VITE_UMAMI_WEBSITE_ID as string | undefined)?.trim() ?? ''
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => (websiteId ? html.replace('__UMAMI_WEBSITE_ID__', websiteId) : html.replace(BLOCK, '')),
    },
  }
}

export default defineConfig({
  plugins: [
    preact(),
    umamiSnippet(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        lang: 'en',
        dir: 'ltr',
        name: 'Draaimolen Festival 2026',
        short_name: 'Draaimolen',
        description: 'Draaimolen Festival 2026 timetable',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#050505',
        theme_color: '#050505',
        categories: ['music', 'entertainment'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,otf,webp,png,json,svg}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
