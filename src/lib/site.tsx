import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { seedBundle } from './seed'
import { publishedToolCount, withToolCount } from '@/tools/count'
import type { HomeSection, SiteBundle, SiteSettings } from './types'

const CACHE_KEY = 'se:bundle'
const TTL = 5 * 60 * 1000

/** Sections added in later versions appear (switched on) until the admin saves a layout that includes them. */
export function withNewSections(rows: HomeSection[]): HomeSection[] {
  if (!rows.length) return seedBundle.sections
  const have = new Set(rows.map((r) => r.key))
  const out = [...rows].sort((a, b) => a.sort_order - b.sort_order)
  seedBundle.sections.forEach((s, i) => {
    if (have.has(s.key)) return
    // place it after the section that precedes it in the default order
    const prev = seedBundle.sections.slice(0, i).reverse().find((p) => have.has(p.key))
    const at = prev ? out.findIndex((r) => r.key === prev.key) + 1 : 0
    out.splice(at, 0, { ...s, id: 'new:' + s.key })
    have.add(s.key)
  })
  return out.map((r, i) => ({ ...r, sort_order: i }))
}

function normalize(raw: Partial<SiteBundle> | null, source: SiteBundle['source']): SiteBundle | null {
  if (!raw || !raw.settings) return null
  const count = publishedToolCount(raw.tools)
  return {
    ...seedBundle,
    ...raw,
    settings: { ...seedBundle.settings, ...raw.settings, links_page: { ...seedBundle.settings.links_page, ...(raw.settings as Partial<SiteSettings>).links_page }, card: { ...seedBundle.settings.card, ...(raw.settings as Partial<SiteSettings>).card } },
    content: raw.content ?? [],
    projects: (raw.projects ?? []).map((p) => ({ ...p, summary: withToolCount(p.summary, count), description_html: withToolCount(p.description_html, count), seo_description: withToolCount(p.seo_description, count) })),
    timeline: raw.timeline ?? [],
    sections: withNewSections(raw.sections ?? []),
    popular_tools: Array.isArray(raw.popular_tools) ? raw.popular_tools : [],
    tools: raw.tools ?? [],
    templates: raw.templates ?? [],
    source,
  } as SiteBundle
}

/** The starter content, with the real tool count written in. */
const seed = normalize(seedBundle, 'seed')!

/** Edge-cached bundle → direct RPC → last good copy → bundled seed. Tools keep working whatever happens. */
export async function loadBundle(force = false): Promise<SiteBundle> {
  if (!force) {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null')
      if (c && Date.now() - c.t < TTL) return normalize(c.b, 'cache')!
    } catch { /* */ }
  }
  let b: SiteBundle | null = null
  if (!import.meta.env.DEV) {
    try {
      const r = await fetch('/api/content', { headers: { accept: 'application/json' } })
      if (r.ok) b = normalize(await r.json(), 'live')
    } catch { /* */ }
  }
  if (!b && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) {
    // Direct fallback (also used in local development). Plain REST call keeps supabase-js out of the public bundle.
    try {
      const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
      const r = await fetch(`${url}/rest/v1/rpc/public_bundle`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) }, body: '{}' })
      if (r.ok) b = normalize(await r.json(), 'live')
    } catch { /* */ }
  }
  if (b) {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), b })); localStorage.setItem(CACHE_KEY, JSON.stringify(b)) } catch { /* */ }
    return b
  }
  try { const last = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (last) return normalize(last, 'cache')! } catch { /* */ }
  return seed
}

export function clearBundleCache() { try { sessionStorage.removeItem(CACHE_KEY) } catch { /* */ } }

const Ctx = createContext<{ bundle: SiteBundle; ready: boolean; refresh: () => void }>({ bundle: seed, ready: false, refresh: () => {} })

export function SiteProvider({ children }: { children: ReactNode }) {
  const [bundle, setBundle] = useState<SiteBundle>(() => {
    try { const last = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return normalize(last, 'cache') ?? seed } catch { return seed }
  })
  const [ready, setReady] = useState(false)
  const refresh = () => { loadBundle(true).then(setBundle) }
  useEffect(() => { loadBundle().then((b) => { setBundle(b); setReady(true) }) }, [])
  // Live preview from Admin → Appearance & Motion and Admin → Homepage & menu (same-origin iframe only)
  const [preview, setPreview] = useState<Partial<SiteSettings> | null>(null)
  useEffect(() => {
    if (window.parent === window) return
    const on = (e: MessageEvent) => { if (e.origin !== location.origin) return; if (e.data?.type === 'se:preview-home') setPreview({ home: e.data.home, announcement: e.data.announcement }); if (e.data?.type === 'se:preview-appearance') { setPreview({ appearance: e.data.appearance }); if (/^#[0-9a-f]{3,8}$/i.test(e.data.accent || '')) document.documentElement.style.setProperty('--accent', e.data.accent) } }
    addEventListener('message', on)
    window.parent.postMessage({ type: 'se:preview-ready' }, location.origin)
    return () => removeEventListener('message', on)
  }, [])
  useEffect(() => {
    if (bundle.settings.accent) document.documentElement.style.setProperty('--accent', bundle.settings.accent)
  }, [bundle.settings.accent])
  const accent2 = (preview?.appearance?.accent_2 ?? bundle.settings.appearance?.accent_2) || ''
  useEffect(() => { if (/^#[0-9a-f]{3,8}$/i.test(accent2)) document.documentElement.style.setProperty('--accent-2', accent2) }, [accent2])
  const shown = useMemo(() => (preview ? { ...bundle, settings: { ...bundle.settings, ...preview } } : bundle), [bundle, preview])
  const v = useMemo(() => ({ bundle: shown, ready, refresh }), [shown, ready])
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export const useSite = () => useContext(Ctx)

export function useContentOf(type: string) {
  const { bundle } = useSite()
  return bundle.content.filter((c) => c.type === type && c.visibility !== 'unlisted').sort((a, b) => a.sort_order - b.sort_order || (b.published_at || '').localeCompare(a.published_at || ''))
}
