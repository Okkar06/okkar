process.env.NODE_ENV = 'test'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { startServer } = require('./helpers/server')

const load = () =>
  import(pathToFileURL(path.join(__dirname, '..', '..', 'client', 'scripts', 'cloudflarePages.mjs')).href)

test('Cloudflare Pages gets the same CSP and headers as the Express server', async (t) => {
  const { buildCsp, buildHeadersFile } = await load()
  const { url, close } = startServer()
  t.after(close)
  const { headers } = await fetch(`${url}/api/health`)

  // Express only adds upgrade-insecure-requests in production.
  assert.equal(buildCsp().replace(';upgrade-insecure-requests', ''), headers.get('content-security-policy'))

  const file = buildHeadersFile('')
  for (const name of [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Cross-Origin-Opener-Policy',
    'Cross-Origin-Resource-Policy',
  ]) {
    assert.ok(file.includes(`  ${name}: ${headers.get(name)}\n`), name)
  }
  assert.match(file, /Strict-Transport-Security: max-age=31536000/)
})

test('the Pages CSP allows exactly the configured API origin', async () => {
  const { buildCsp } = await load()
  assert.match(buildCsp('https://api.example/'), /connect-src 'self' https:\/\/api\.example;/)
  assert.throws(() => buildCsp('api.example'))
})
