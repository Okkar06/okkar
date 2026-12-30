const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const load = () => import(pathToFileURL(path.join(__dirname, '..', '..', 'client', 'scripts', 'seo.mjs')).href)

const content = {
  name: { first: 'A', last: 'B' },
  contact: { githubUrl: 'https://github.com/x', linkedinUrl: 'https://linkedin.com/in/x' },
}

test('the site address: explicit, then Cloudflare (without the deploy id), then Render', async () => {
  const { resolveSiteUrl } = await load()
  const CF_PAGES_URL = 'https://a1b2c3d4.okkar.pages.dev'
  assert.equal(resolveSiteUrl({ VITE_SITE_URL: 'https://okkar.dev/', CF_PAGES_URL }), 'https://okkar.dev')
  assert.equal(resolveSiteUrl({ CF_PAGES_URL }), 'https://okkar.pages.dev')
  assert.equal(resolveSiteUrl({ CF_PAGES_URL: 'https://okkar.pages.dev' }), 'https://okkar.pages.dev')
  assert.equal(resolveSiteUrl({ RENDER_EXTERNAL_URL: 'https://okkar.onrender.com' }), 'https://okkar.onrender.com')
  assert.equal(resolveSiteUrl({}), '')
})

test('absolute-only tags are left out when the address is unknown, and JSON-LD cannot close its tag', async () => {
  const { buildTags } = await load()
  const tags = (siteUrl) => JSON.stringify(buildTags({ siteUrl, title: 'T', description: '</script>', content }))
  assert.match(tags('https://okkar.dev'), /https:\/\/okkar\.dev\/og-image\.png/)
  assert.doesNotMatch(tags(''), /og:image|canonical/)
  const jsonLd = buildTags({ siteUrl: '', title: 'T', description: '</script>', content }).at(-1).children
  assert.doesNotMatch(jsonLd, /</)
  assert.equal(JSON.parse(jsonLd).description, '</script>')
})
