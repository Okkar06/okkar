import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { DEFAULT_API_URL, cloudflarePages } from './scripts/cloudflarePages.mjs'
import { resolveSiteUrl, seo } from './scripts/seo.mjs'
import { CONTENT } from './src/data/content.js'
import { derivePalette } from './src/theme/palette.js'
import { DEFAULT_THEME } from './src/theme/presets.js'

// index.html cannot read a CSS custom property, so the default browser-chrome
// colour is stamped into <meta name="theme-color"> from the theme engine here
// rather than being written into the HTML by hand.
const themeColorMeta = () => ({
  name: 'theme-color-meta',
  transformIndexHtml: (html) =>
    html.replace('%THEME_COLOR%', derivePalette(DEFAULT_THEME.color, DEFAULT_THEME.mode).themeColor),
})

// CF_PAGES is set by Cloudflare's own builds.
if (process.env.CF_PAGES && !process.env.VITE_API_BASE_URL) process.env.VITE_API_BASE_URL = DEFAULT_API_URL

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    themeColorMeta(),
    seo(resolveSiteUrl({ ...process.env, ...loadEnv(mode, import.meta.dirname, 'VITE_') }), CONTENT),
    cloudflarePages(loadEnv(mode, import.meta.dirname, 'VITE_').VITE_API_BASE_URL),
  ],
  // Whether the resume has been added yet (see ContactSection).
  define: {
    'import.meta.env.HAS_RESUME': existsSync(join(import.meta.dirname, 'public', CONTENT.contact.resumeUrl)),
  },
  // `npm run dev` and `npm run preview` pass API calls on to the local server.
  server: { proxy: { '/api': 'http://localhost:4000' } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
    restoreMocks: true,
    // A few workers start reliably even on a slow or synced disk.
    maxWorkers: 3,
  },
}))
