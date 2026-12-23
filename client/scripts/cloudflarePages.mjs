/**
 * What Cloudflare Pages needs next to the built site. Pages serves static
 * files only, so the headers Express sends (server/src/middleware/security.js)
 * have to be repeated in a `_headers` file. A server test keeps the two
 * content security policies in step.
 */
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Where the Express API runs. Only used for builds on Cloudflare Pages that do
// not set VITE_API_BASE_URL themselves: there is no API on Pages.
export const DEFAULT_API_URL = 'https://okkar.onrender.com'

export function buildCsp(apiBaseUrl = '') {
  // The contact form's API is on another origin, which the CSP must allow.
  // An invalid URL throws here and fails the build, not the visitor's form.
  const connect = apiBaseUrl ? `'self' ${new URL(apiBaseUrl).origin}` : "'self'"

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "script-src 'self'",
    "script-src-attr 'none'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connect}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join(';')
}

export function buildHeadersFile(apiBaseUrl) {
  return `/*
  Content-Security-Policy: ${buildCsp(apiBaseUrl)}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`
}

/** Vite plugin: writes `_headers` and `404.html` into the build. */
export function cloudflarePages(apiBaseUrl) {
  return {
    name: 'cloudflare-pages',
    apply: 'build',
    writeBundle({ dir }) {
      writeFileSync(join(dir, '_headers'), buildHeadersFile(apiBaseUrl))
      // Without a 404.html, Pages answers unknown URLs with the home page and
      // a 200. The app itself picks the 404 screen from the path.
      copyFileSync(join(dir, 'index.html'), join(dir, '404.html'))
    },
  }
}
