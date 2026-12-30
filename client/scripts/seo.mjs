/**
 * Link previews and search: writes the Open Graph, Twitter, canonical and
 * JSON-LD tags into index.html, and robots.txt and sitemap.xml next to it.
 * The words come from src/data/content.js and index.html's own title and
 * description, so there is nothing to keep in step by hand.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const IMAGE = '/og-image.png' // 1200x630, in public/

/**
 * The site's public address, without a trailing slash. Previews need absolute
 * URLs, so with no address known the tags that need one are left out.
 */
export function resolveSiteUrl(env = process.env) {
  if (env.VITE_SITE_URL) return new URL(env.VITE_SITE_URL).origin
  if (env.CF_PAGES_URL) {
    // https://<deploy id>.<project>.pages.dev -> the project's own address.
    const host = new URL(env.CF_PAGES_URL).hostname.split('.').slice(-3).join('.')
    return `https://${host}`
  }
  if (env.RENDER_EXTERNAL_URL) return new URL(env.RENDER_EXTERNAL_URL).origin
  return ''
}

const meta = (key, name, content) => ({ tag: 'meta', attrs: { [key]: name, content }, injectTo: 'head' })

export function buildTags({ siteUrl, title, description, content }) {
  const name = `${content.name.first} ${content.name.last}`
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    jobTitle: 'Full-stack Developer',
    description,
    ...(siteUrl ? { url: `${siteUrl}/` } : {}),
    address: { '@type': 'PostalAddress', addressCountry: 'SG' },
    sameAs: [content.contact.githubUrl, content.contact.linkedinUrl],
  }

  return [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', name),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('name', 'twitter:card', 'summary_large_image'),
    ...(siteUrl
      ? [
          meta('property', 'og:url', `${siteUrl}/`),
          meta('property', 'og:image', siteUrl + IMAGE),
          meta('property', 'og:image:width', '1200'),
          meta('property', 'og:image:height', '630'),
          meta('property', 'og:image:alt', `${name}, full-stack developer: arcade-style portfolio`),
          { tag: 'link', attrs: { rel: 'canonical', href: `${siteUrl}/` }, injectTo: 'head' },
        ]
      : []),
    // Data, not a script the browser runs, so the CSP's script-src allows it.
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      children: JSON.stringify(person).replaceAll('<', '\\u003c'),
      injectTo: 'head',
    },
  ]
}

/** Vite plugin. */
export function seo(siteUrl, content) {
  return {
    name: 'seo',
    transformIndexHtml(html) {
      const title = html.match(/<title>(.*?)<\/title>/s)[1]
      const description = html.match(/name="description"\s+content="(.*?)"/s)[1]
      return buildTags({ siteUrl, title, description, content })
    },
    writeBundle({ dir }) {
      const sitemap = siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ''
      writeFileSync(join(dir, 'robots.txt'), `User-agent: *\nAllow: /\n${sitemap}`)
      if (!siteUrl) return
      writeFileSync(
        join(dir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/0.9">\n  <url><loc>${siteUrl}/</loc></url>\n</urlset>\n`,
      )
    },
  }
}
