import { useEffect, useState } from 'react'
import { supabaseConfig } from '@/lib/supabaseConfig'
import { BUILT_IN_FONTS, registerFonts, uploadedFamily } from './fonts'
import { STARTER_CATEGORIES, STARTER_TEMPLATES } from './starters'
import type { Category, FontDef, Lang, Layer, Template } from './types'

export interface TemplateRow { id: string; slug: string; title: string; category: string; lang: Lang; width: number; height: number; background: string; layers: Layer[]; preview: string | null; published: boolean; sort: number }
export interface FontRow { id: string; path?: string; label: string; script: 'he' | 'en'; url: string; licensed: boolean; license_note: string; enabled: boolean; sort: number }

export interface SimchaData { categories: Category[]; templates: Template[]; fonts: FontDef[]; ready: boolean; live: boolean }

export const rowToTemplate = (r: TemplateRow): Template => ({ ...r, layers: Array.isArray(r.layers) ? r.layers : [], source: 'db' })
export const rowToFont = (r: FontRow): FontDef => ({ id: `u-${r.id}`, label: r.label, family: uploadedFamily(`u-${r.id}`, r.script), script: r.script, url: r.url })

const ADDED = new Set(['simcha', 'sympathy'])

/** One card for each design: the languages of a design are offered together. Keeps the first of each, in order. */
export function oneEach(list: Template[]): Template[] {
  const seen = new Set<string>()
  return list.filter((t) => !t.design || (!seen.has(t.design) && !!seen.add(t.design)))
}

/**
 * Starter templates and categories, overlaid with whatever the admin saved: a saved template with
 * a starter's slug replaces that starter (so unpublishing it hides the starter too).
 */
export function merge(cats: Category[] | null, rows: TemplateRow[] | null, fonts: FontRow[] | null, includeDrafts = false): Omit<SimchaData, 'ready' | 'live'> {
  const saved = (rows ?? []).map(rowToTemplate)
  const bySlug = new Map(saved.map((t) => [t.slug, t]))
  // An edited copy still belongs with the other languages of its design
  for (const s of STARTER_TEMPLATES) { const t = s.design && bySlug.get(s.slug); if (t) t.design = s.design }
  const templates = [...STARTER_TEMPLATES.filter((s) => !bySlug.has(s.slug)), ...saved]
    .filter((t) => includeDrafts || t.published)
    .sort((a, b) => a.sort - b.sort)
  // Occasions added after the database was set up show until it has them too (supabase/migrations/0030_simcha_occasions.sql)
  const own = cats && cats.length ? [...cats, ...STARTER_CATEGORIES.filter((c) => ADDED.has(c.id) && !cats.some((x) => x.id === c.id))] : STARTER_CATEGORIES
  const categories = own.slice().sort((a, b) => a.sort - b.sort)
  const uploaded = (fonts ?? []).filter((f) => includeDrafts || (f.enabled && f.licensed)).map(rowToFont)
  return { categories, templates, fonts: [...BUILT_IN_FONTS, ...uploaded] }
}

async function rest<T>(path: string): Promise<T | null> {
  const c = await supabaseConfig()
  if (!c) return null
  try {
    const r = await fetch(`${c.url}/rest/v1/${path}`, { headers: { apikey: c.key, ...(c.key.startsWith('eyJ') ? { authorization: `Bearer ${c.key}` } : {}) } })
    return r.ok ? ((await r.json()) as T) : null
  } catch { return null }
}

let cached: Promise<Omit<SimchaData, 'ready'>> | null = null
export function loadSimcha() {
  cached ??= (async () => {
    const [cats, rows, fonts] = await Promise.all([
      rest<Category[]>('simcha_categories?select=id,name,name_he,sort,enabled&enabled=eq.true&order=sort'),
      rest<TemplateRow[]>('simcha_templates?select=id,slug,title,category,lang,width,height,background,layers,preview,published,sort&published=eq.true&order=sort'),
      rest<FontRow[]>('simcha_fonts?select=id,label,script,url,licensed,license_note,enabled,sort&order=sort'),
    ])
    return { ...merge(cats, rows, fonts), live: rows !== null }
  })()
  return cached
}

const initial = (): SimchaData => ({ ...merge(null, null, null), ready: false, live: false })

/** Everything the public gallery and editor need. Works on the starters alone if Supabase isn't reachable. */
export function useSimcha(): SimchaData {
  const [d, setD] = useState<SimchaData>(initial)
  useEffect(() => {
    let on = true
    loadSimcha().then((x) => { if (on) { registerFonts(x.fonts); setD({ ...x, ready: true }) } })
    return () => { on = false }
  }, [])
  return d
}
