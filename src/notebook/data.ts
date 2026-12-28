import { useEffect, useState } from 'react'
import { supabaseConfig } from '@/lib/supabase'

/** One project in the notebook: everything a page shows lives in this one record. */
export type PageStyle = 'sketch' | 'checklist' | 'countdown'
export interface Task { id: string; text: string; done: boolean }
export interface NotebookPage {
  id: string
  sort: number
  title: string
  question: string
  description: string
  status: string
  link: string | null
  style: PageStyle
  /** Sketch: the picture */
  image: string | null
  /** Checklist: the rows */
  tasks: Task[]
  /** Countdown: local date and time ("2027-03-07T19:00") in the given time zone */
  event_at: string | null
  timezone: string
  published: boolean
  hidden: boolean
}
export interface NotebookSettings { cover_title: string; opening_line: string }
export interface NotebookData { settings: NotebookSettings; pages: NotebookPage[] }

export const STYLE_LABELS: Record<PageStyle, string> = { sketch: 'Sketch / Image', checklist: 'Interactive Checklist', countdown: 'Countdown' }

export const DEFAULT_SETTINGS: NotebookSettings = {
  cover_title: 'Shloimy Eisenbach',
  opening_line: 'Most of my projects start with a question I can’t leave alone.',
}

/** The starting pages. Used until the notebook tables exist in the database (and as the first rows there). */
export const DEFAULT_PAGES: NotebookPage[] = [
  {
    id: 'shabbos-reminder', sort: 10, title: 'Shabbos Reminder', question: 'What still needs doing before Shabbos?',
    description: 'A short list that follows you through Friday, so nothing is left for the last minute.',
    status: 'Building', link: '/tools/shabbos', style: 'checklist', image: null,
    tasks: [
      { id: 't1', text: 'Set the urn', done: false },
      { id: 't2', text: 'Turn on the blech', done: false },
      { id: 't3', text: 'Tear toilet paper', done: true },
      { id: 't4', text: 'Charge the phone off', done: false },
      { id: 't5', text: 'Light candles 6:42', done: false },
    ],
    event_at: null, timezone: 'America/New_York', published: true, hidden: false,
  },
  {
    id: 'brush-bin', sort: 20, title: 'Brush & Bin', question: 'Could the toilet brush fit into the footprint of the trash can?',
    description: 'One footprint for two things that always stand side by side: the brush docks into a channel in the back of the can.',
    status: 'Exploring', link: null, style: 'sketch', image: '/notebook/brush-bin-sketch.svg',
    tasks: [], event_at: null, timezone: 'America/New_York', published: true, hidden: false,
  },
]

export const newPage = (sort: number): NotebookPage => ({
  id: '', sort, title: 'New project', question: 'What if…?', description: '', status: 'Exploring', link: null, style: 'sketch',
  image: null, tasks: [], event_at: null, timezone: 'America/New_York', published: false, hidden: false,
})

/** Cleans a row from the database into a page the scene can draw. */
export function rowToPage(r: Partial<NotebookPage> & { id: string }): NotebookPage {
  const style: PageStyle = r.style === 'checklist' || r.style === 'countdown' ? r.style : 'sketch'
  return {
    id: r.id, sort: r.sort ?? 1000, title: r.title ?? '', question: r.question ?? '', description: r.description ?? '',
    status: r.status ?? '', link: r.link || null, style, image: r.image || null,
    tasks: Array.isArray(r.tasks) ? r.tasks.filter((t) => t && typeof t.text === 'string').map((t, i) => ({ id: String(t.id ?? i), text: t.text, done: !!t.done })) : [],
    event_at: r.event_at || null, timezone: r.timezone || 'America/New_York', published: r.published ?? true, hidden: r.hidden ?? false,
  }
}

async function rest<T>(path: string): Promise<T | null> {
  const c = await supabaseConfig()
  if (!c) return null
  try {
    const r = await fetch(`${c.url}/rest/v1/${path}`, { headers: { apikey: c.key, ...(c.key.startsWith('eyJ') ? { authorization: `Bearer ${c.key}` } : {}) }, cache: 'no-store' })
    return r.ok ? ((await r.json()) as T) : null
  } catch { return null }
}

/** Loads the notebook fresh from the database each visit, so edits show up without a deploy. */
export async function loadNotebook(): Promise<NotebookData> {
  const [s, p] = await Promise.all([
    rest<NotebookSettings[]>('notebook_settings?select=cover_title,opening_line&id=eq.1'),
    rest<NotebookPage[]>('notebook_pages?select=*&published=is.true&hidden=is.false&order=sort.asc,created_at.asc'),
  ])
  return {
    settings: { ...DEFAULT_SETTINGS, ...(s?.[0] ?? {}) },
    // Until the tables exist, show the starting pages
    pages: p ? p.map(rowToPage) : DEFAULT_PAGES,
  }
}

export function useNotebook() {
  const [data, setData] = useState<NotebookData | null>(null)
  useEffect(() => { let on = true; loadNotebook().then((d) => on && setData(d)); return () => { on = false } }, [])
  return data
}

/** Time left until a local date and time in a time zone. */
export function countdownTo(eventAt: string, timeZone: string, now = Date.now()) {
  const m = eventAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number)
  // Find the UTC moment whose wall-clock time in the zone equals the chosen time
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const offset = (t: number) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t))
    const g = (k: string) => Number(parts.find((p) => p.type === k)?.value)
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - t
  }
  let at: number
  try { at = guess - offset(guess); at = guess - offset(at) } catch { return null }
  const ms = Math.max(0, at - now)
  return { at, done: ms === 0, days: Math.floor(ms / 864e5), hours: Math.floor(ms / 36e5) % 24, minutes: Math.floor(ms / 6e4) % 60, seconds: Math.floor(ms / 1e3) % 60 }
}
