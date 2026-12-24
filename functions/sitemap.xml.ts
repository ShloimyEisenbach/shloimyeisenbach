import { esc, getBundle, type Env } from './_lib'
import { TOOL_SLUGS } from '../src/tools/slugs'

export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const origin = env.SITE_URL || new URL(request.url).origin
  const b = await getBundle(env, { waitUntil })
  const urls: { loc: string; lastmod?: string }[] = ['', '/about', '/projects', '/studio', '/ideas', '/lab', '/timeline', '/now', '/contact', '/tools', '/simcha', '/universe', '/light', '/new', '/privacy', '/links', '/card'].map((p) => ({ loc: origin + p }))
  const disabled = new Set((b?.tools || []).filter((t: any) => t.enabled === false).map((t: any) => t.slug))
  for (const s of TOOL_SLUGS) if (!disabled.has(s)) urls.push({ loc: `${origin}/tools/${s}` })
  const base: Record<string, string> = { article: '/ideas/', creative: '/studio/', lab: '/lab/' }
  for (const p of b?.projects || []) if (p.visibility === 'public') urls.push({ loc: `${origin}/projects/${p.slug}`, lastmod: p.updated_at })
  for (const c of b?.content || []) if (c.visibility === 'public' && base[c.type]) urls.push({ loc: origin + base[c.type] + c.slug, lastmod: c.updated_at })
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
}
