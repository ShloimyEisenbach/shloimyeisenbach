import { TOOLS, CATEGORY_LABELS } from '@/tools/registry'
import type { SiteBundle } from './types'

export interface CatalogItem { id: string; title: string; subtitle: string; path: string; group: 'Pages' | 'Projects' | 'Ideas' | 'Studio' | 'Lab' | 'Tools'; keywords: string }

export const PAGES: CatalogItem[] = [
  ['Home', '/'], ['About', '/about'], ['Projects', '/projects'], ['Creative Studio', '/studio'], ['Ideas & Thoughts', '/ideas'],
  ['The Lab', '/lab'], ['Timeline', '/timeline'], ['Currently', '/now'], ['Contact', '/contact'], ['Toolbox', '/tools'], ['Explore my universe', '/universe'], ['Links', '/links'], ['Contact card', '/card'],
].map(([t, p]) => ({ id: 'page:' + p, title: t, subtitle: 'Page', path: p, group: 'Pages' as const, keywords: t.toLowerCase() }))

export function enabledTools(b: SiteBundle) {
  const cfg = new Map(b.tools.map((t) => [t.slug, t]))
  return TOOLS.filter((t) => cfg.get(t.slug)?.enabled !== false)
    .map((t) => {
      const c = cfg.get(t.slug)
      return { ...t, title: c?.title || t.title, description: c?.description || t.description, featured: c?.featured ?? ['countdown', 'invitation', 'pdf-studio', 'shabbos'].includes(t.slug), order: c?.sort_order ?? TOOLS.indexOf(t), instructions: c?.instructions ?? null, dailyLimit: c?.daily_limit ?? null }
    })
    .sort((a, b) => a.order - b.order)
}

export function buildCatalog(b: SiteBundle): CatalogItem[] {
  const groupOf = { article: 'Ideas', creative: 'Studio', lab: 'Lab' } as const
  const basePath = { article: '/ideas/', creative: '/studio/', lab: '/lab/' } as const
  return [
    ...PAGES,
    ...b.projects.filter((p) => p.visibility !== 'unlisted').map((p) => ({ id: 'project:' + p.id, title: p.title, subtitle: p.summary, path: '/projects/' + p.slug, group: 'Projects' as const, keywords: (p.technologies.join(' ') + ' ' + p.kind).toLowerCase() })),
    ...b.content.filter((c) => c.type !== 'now' && c.visibility !== 'unlisted').map((c) => ({ id: c.type + ':' + c.id, title: c.title, subtitle: c.excerpt, path: basePath[c.type as 'article'] + c.slug, group: groupOf[c.type as 'article'], keywords: (c.tags.join(' ') + ' ' + (c.category || '')).toLowerCase() })),
    ...enabledTools(b).map((t) => ({ id: 'tool:' + t.slug, title: t.title, subtitle: CATEGORY_LABELS[t.category], path: '/tools/' + t.slug, group: 'Tools' as const, keywords: t.keywords.join(' ') })),
  ]
}

export function searchCatalog(items: CatalogItem[], q: string) {
  const s = q.trim().toLowerCase()
  if (!s) return items
  const terms = s.split(/\s+/)
  return items
    .map((i) => {
      const hay = (i.title + ' ' + i.subtitle + ' ' + i.keywords).toLowerCase()
      if (!terms.every((t) => hay.includes(t))) return null
      const score = (i.title.toLowerCase().startsWith(s) ? 3 : 0) + (i.title.toLowerCase().includes(s) ? 2 : 0)
      return { i, score }
    })
    .filter(Boolean)
    .sort((a, b) => b!.score - a!.score)
    .map((x) => x!.i)
}
