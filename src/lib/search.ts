import { CATEGORY_LABELS } from '@/tools/registry'
import { PAGES, enabledTools } from './catalog'
import { mergeHome } from './home'
import type { SiteBundle } from './types'
import { OCCASIONS, WORDS } from './searchWords'

/** Site search. Everything runs in the visitor's browser: no service, no cost, nothing they type is sent anywhere. */
export type SearchKind = 'Tool' | 'Invitation' | 'Project' | 'Creative work' | 'Article' | 'Lab' | 'Page'
export interface SearchDoc {
  id: string; kind: SearchKind; title: string; text: string; path: string
  slug?: string; glyph?: string; image?: string | null
  /** Phrases that should lead here */
  words?: string
}
export interface SimchaIndex { categories: { id: string; name: string; name_he: string }[]; templates: { slug: string; title: string; category: string; source: string; design?: string }[] }

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ', װ: 'וו', ױ: 'וי', ײ: 'יי' }
/** Lower case, no accents or nikud, final letters like regular ones, no punctuation inside words. */
export const normalize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').replace(/['’‘`"“”׳״]/g, '').replace(/[ךםןףץװױײ]/g, (c) => FINALS[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const STOP = new Set(normalize('a an the to for of on in at with and or my me i im we you your is are be it this that want wanna need would like can could how do does make making create build get find use please some something online free maker generator app של את אני רוצה צריך לעשות ליצור להכין איך עם על או זה איך איך וויל דארף מאכן א אן פאר צו מיט די דער דאס און מיר').split(' '))

/** Edits between two words, a swap of neighbours counting as one. Stops counting above `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1)
      row.push(v); if (v < best) best = v
    }
    if (best > max) return max + 1
    two = one; one = row
  }
  return one[b.length]
}

/** How well a typed word matches a word in the index (0 = not at all, 1 = the same word). */
function match(q: string, w: string): number {
  if (q === w) return 1
  if (q.length >= 2 && w.startsWith(q)) return 0.6 + 0.3 * (q.length / w.length)
  if (w.length >= 4 && q.startsWith(w) && q.length - w.length <= 3) return 0.75 // invitations → invitation
  if (/^[הובלמשכד]/.test(q) && q.length >= 4 && q.slice(1) === w) return 0.85 // להזמנה → הזמנה
  if (q.length >= 4 && w.includes(q)) return 0.45
  const max = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0
  if (max && (q[0] === w[0] || q.length >= 5)) {
    const d = distance(q, w, max)
    if (d <= max) return 0.7 - 0.12 * d
    // still typing a misspelled word
    if (w.length > q.length && q.length >= 5 && distance(q, w.slice(0, q.length), 1) <= 1) return 0.45
  }
  return 0
}

interface Entry { doc: SearchDoc; title: string; phrases: string[]; words: [string, number][] }
export type SearchIndex = Entry[]

export function buildIndex(docs: SearchDoc[]): SearchIndex {
  return docs.map((doc) => {
    const title = normalize(doc.title), phrases = [title, ...(doc.words ?? '').split(',').map(normalize)].filter(Boolean)
    const w = new Map<string, number>()
    const add = (t: string, v: number) => t.split(' ').forEach((x) => { if (x && (w.get(x) ?? 0) < v) w.set(x, v) })
    add(title, 1); phrases.slice(1).forEach((p) => add(p, 0.85)); add(normalize(doc.text), 0.35)
    return { doc, title, phrases, words: [...w] }
  })
}

export function searchIndex(index: SearchIndex, query: string, limit = 8): SearchDoc[] {
  const q = normalize(query)
  if (!q) return []
  const all = q.split(' '), kept = all.filter((t) => !STOP.has(t)), terms = kept.length ? kept : all
  const core = terms.join(' ')
  const out: { doc: SearchDoc; s: number }[] = []
  for (const e of index) {
    let sum = 0, hit = 0
    for (const t of terms) {
      let best = 0
      for (const [w, weight] of e.words) { const m = match(t, w) * weight; if (m > best) best = m; if (best === 1) break }
      if (best > 0.15) { hit++; sum += best }
    }
    if (!hit) continue
    const cover = hit / terms.length
    if (terms.length > 1 && cover < 0.5) continue
    let s = (sum / terms.length) * cover
    if (e.title === q || e.title === core) s += 1
    else if (e.phrases.some((p) => p === q || p === core)) s += 0.8
    else if (core.length >= 3 && e.phrases.some((p) => p.startsWith(core))) s += 0.35
    if (e.doc.kind === 'Tool' || e.doc.kind === 'Invitation') s *= 1.08
    if (e.doc.id.startsWith('design:')) s *= 0.6
    out.push({ doc: e.doc, s })
  }
  const top = Math.max(0, ...out.map((x) => x.s))
  return out.filter((x) => x.s >= top * 0.3 && x.s > 0.12).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.doc)
}

/** Everything that can be found on the site right now: only published tools, projects and work are included. */
export function siteDocs(b: SiteBundle, simcha?: SimchaIndex | null): SearchDoc[] {
  const extra = new Map<string, string>()
  for (const w of mergeHome(b.settings.home).search.words) if (w.path) extra.set(w.path, [extra.get(w.path), w.words].filter(Boolean).join(','))
  const words = (path: string, more = '') => [WORDS[path], extra.get(path), more].filter(Boolean).join(',')
  const base = { article: ['/ideas/', 'Article'], creative: ['/studio/', 'Creative work'], lab: ['/lab/', 'Lab'] } as const
  const hidden = new Set(['/', '/links', '/card'])
  // A design made in several languages is found once
  const designsShown = new Set<string>(), one = (simcha?.templates ?? []).filter((t) => !t.design || (!designsShown.has(t.design) && !!designsShown.add(t.design)))
  return [
    ...enabledTools(b).map((t): SearchDoc => ({ id: 'tool:' + t.slug, slug: t.slug, kind: 'Tool', title: t.title, text: t.description || CATEGORY_LABELS[t.category], path: '/tools/' + t.slug, glyph: t.glyph, words: words('/tools/' + t.slug, t.keywords.join(',')) })),
    { id: 'page:/simcha', kind: 'Invitation', title: 'Simcha Studio', text: 'Design an invitation in English, Hebrew or Yiddish', path: '/simcha', image: '/simcha/thumb/wedding-1.webp', words: words('/simcha') },
    ...(simcha?.categories ?? []).flatMap((c): SearchDoc[] => {
      const designs = one.filter((t) => t.category === c.id)
      if (!designs.length) return []
      const p = `/simcha?c=${c.id}`, names = (OCCASIONS[c.id] ?? c.name).split(',').map((x) => x.trim())
      const first = designs.find((t) => t.source === 'starter')
      return [{ id: 'occasion:' + c.id, kind: 'Invitation', title: c.id === 'sympathy' ? c.name : `${c.name} invitations`, text: `Simcha Studio · ${designs.length} ${designs.length === 1 ? 'design' : 'designs'}`, path: p, image: first ? `/simcha/thumb/${first.slug}.webp` : null, words: words(p, [c.name_he, ...names, ...names.map((x) => (/[א-ת]/.test(x) ? `הזמנה ${x}` : `${x} invitation`)), 'invite', 'announcement', 'איינלאדונג'].join(',')) }]
    }),
    ...one.map((t): SearchDoc => ({ id: 'design:' + t.slug, kind: 'Invitation', title: t.title, text: 'Simcha Studio design', path: '/simcha/' + t.slug, image: t.source === 'starter' ? `/simcha/thumb/${t.slug}.webp` : null })),
    ...b.projects.filter((p) => p.visibility === 'public').map((p): SearchDoc => ({ id: 'project:' + p.id, kind: 'Project', title: p.title, text: p.summary, path: '/projects/' + p.slug, image: p.cover_url, words: words('/projects/' + p.slug, [p.kind, ...p.technologies].join(',')) })),
    ...b.content.filter((c) => c.type in base && c.visibility === 'public').map((c): SearchDoc => { const [root, kind] = base[c.type as keyof typeof base]; return { id: c.type + ':' + c.id, kind, title: c.title, text: c.excerpt || c.category || kind, path: root + c.slug, image: c.cover_url, words: words(root + c.slug, [...c.tags, c.category ?? '', c.subtype ?? ''].join(',')) } }),
    ...PAGES.filter((p) => !hidden.has(p.path) && p.path !== '/simcha').map((p): SearchDoc => ({ id: p.id, kind: 'Page', title: p.title, text: PAGE_TEXT[p.path] ?? '', path: p.path, words: words(p.path) })),
    { id: 'page:/account', kind: 'Page', title: 'Your account', text: 'Sign in and see what you saved', path: '/account', words: words('/account') },
    { id: 'page:/privacy', kind: 'Page', title: 'Privacy', text: 'What this site counts, and what it never collects', path: '/privacy', words: words('/privacy') },
  ]
}

const PAGE_TEXT: Record<string, string> = {
  '/about': 'Who Shloimy is and what gets built here', '/projects': 'Apps, websites and businesses', '/studio': 'Videos, designs and digital projects', '/ideas': 'Articles and thoughts',
  '/lab': 'Experiments and demos', '/timeline': 'The story so far', '/now': 'What Shloimy is working on', '/contact': 'Send a message or an email', '/tools': 'Every free tool in one place',
  '/universe': 'Fly through the site as a solar system', '/new': 'The latest additions', '/light': 'Draw with light',
}
