import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { seedBundle } from './seed'
import type { SiteBundle, SiteSettings } from './types'

const CACHE_KEY = 'se:bundle'
const TTL = 5 * 60 * 1000

function normalize(raw: Partial<SiteBundle> | null, source: SiteBundle['source']): SiteBundle | null {
  if (!raw || !raw.settings) return null
  return {
    ...seedBundle,
    ...raw,
    settings: { ...seedBundle.settings, ...raw.settings, links_page: { ...seedBundle.settings.links_page, ...(raw.settings as Partial<SiteSettings>).links_page }, card: { ...seedBundle.settings.card, ...(raw.settings as Partial<SiteSettings>).card } },
    content: raw.content ?? [],
    projects: raw.projects ?? [],
    timeline: raw.timeline ?? [],
    sections: raw.sections?.length ? raw.sections : seedBundle.sections,
    tools: raw.tools ?? [],
    templates: raw.templates ?? [],
    source,
  } as SiteBundle
}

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
  return seedBundle
}

export function clearBundleCache() { try { sessionStorage.removeItem(CACHE_KEY) } catch { /* */ } }

const Ctx = createContext<{ bundle: SiteBundle; ready: boolean; refresh: () => void }>({ bundle: seedBundle, ready: false, refresh: () => {} })

export function SiteProvider({ children }: { children: ReactNode }) {
  const [bundle, setBundle] = useState<SiteBundle>(() => {
    try { const last = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return normalize(last, 'cache') ?? seedBundle } catch { return seedBundle }
  })
  const [ready, setReady] = useState(false)
  const refresh = () => { loadBundle(true).then(setBundle) }
  useEffect(() => { loadBundle().then((b) => { setBundle(b); setReady(true) }) }, [])
  useEffect(() => {
    if (bundle.settings.accent) document.documentElement.style.setProperty('--accent', bundle.settings.accent)
  }, [bundle.settings.accent])
  const v = useMemo(() => ({ bundle, ready, refresh }), [bundle, ready])
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export const useSite = () => useContext(Ctx)

export function useContentOf(type: string) {
  const { bundle } = useSite()
  return bundle.content.filter((c) => c.type === type && c.visibility !== 'unlisted').sort((a, b) => a.sort_order - b.sort_order || (b.published_at || '').localeCompare(a.published_at || ''))
}
