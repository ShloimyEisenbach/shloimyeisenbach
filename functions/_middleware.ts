import { getBundle, withSecurity, type Env } from './_lib'
import { imageUrl } from '../src/lib/drive'
import { publishedToolCount, withToolCount } from '../src/tools/count'
import { TOOL_ABOUT, TOOL_TITLES as TITLES } from '../src/tools/slugs'

/**
 * Runs only for detail routes (see public/_routes.json). Injects the real title, description,
 * canonical URL and Open Graph tags into the HTML so WhatsApp, search engines and social networks
 * see a proper preview without client-side rendering.
 */
const TOOL_TITLES: Record<string, string> = TITLES

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const { request, env, next, waitUntil } = ctx
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname === '/sitemap.xml') return next()
  const res = await next()
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res

  const [, section, slug] = url.pathname.split('/')
  let meta: { title: string; description: string; image?: string | null; type?: string } | null = null
  if (section === 'tools' && slug && TOOL_TITLES[slug]) {
    meta = { title: `${TOOL_TITLES[slug]} — free online tool`, description: TOOL_ABOUT[slug] ?? 'Free, no sign-up, and your files stay on your device. Created by Shloimy.' }
  } else if (slug) {
    const b = await getBundle(env, { waitUntil })
    if (section === 'projects') {
      const p = b?.projects?.find((x: any) => x.slug === slug)
      if (p) meta = { title: p.seo_title || p.title, description: withToolCount(p.seo_description || p.summary, publishedToolCount(b.tools)), image: p.cover_url }
    } else {
      const type = { ideas: 'article', studio: 'creative', lab: 'lab' }[section as 'ideas']
      const c = type && b?.content?.find((x: any) => x.type === type && x.slug === slug)
      if (c) meta = { title: c.seo_title || c.title, description: c.seo_description || c.excerpt, image: c.cover_url, type: type === 'article' ? 'article' : 'website' }
    }
  }
  if (!meta) return withSecurity(res)
  const origin = env.SITE_URL || url.origin
  const full = `${meta.title} — Shloimy Eisenbach`
  const img = imageUrl(meta.image, 1200) || `${origin}/og.png`
  const set = (name: string, attr: 'name' | 'property', value: string) => ({ element(el: Element) { if (el.getAttribute(attr) === name) el.setAttribute('content', value) } })
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(full) } })
    .on('meta[name="description"]', set('description', 'name', meta.description))
    .on('meta[property="og:title"]', set('og:title', 'property', full))
    .on('meta[property="og:description"]', set('og:description', 'property', meta.description))
    .on('meta[property="og:image"]', set('og:image', 'property', img))
    .on('meta[property="og:type"]', set('og:type', 'property', meta.type || 'website'))
    .on('head', { element(el) { el.append(`<link rel="canonical" href="${origin}${url.pathname}"><meta property="og:url" content="${origin}${url.pathname}">`, { html: true }) } })
    .transform(withSecurity(res))
}
