import { lazy, Suspense, useEffect, useState } from 'react'

const SearchPanel = lazy(() => import('./SearchPanel'))

/** Opens the site search from anywhere, with an optional first question. */
export const openSearch = (query = '') => window.dispatchEvent(new CustomEvent('se:search', { detail: query }))
/** Fetches the search panel ahead of time, when someone is about to use it. */
export const warmSearch = () => { import('./SearchPanel').catch(() => {}) }

/** Ctrl/⌘ K and every search button open the same panel. Its code loads the first time it's needed. */
export function SiteSearch() {
  const [open, setOpen] = useState(false)
  const [used, setUsed] = useState(false)
  const [start, setStart] = useState('')
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const show = (e: Event) => { setStart((e as CustomEvent<string>).detail || ''); setTurn((n) => n + 1); setUsed(true); setOpen(true) }
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setStart(''); setTurn((n) => n + 1); setUsed(true); setOpen((o) => !o) } }
    addEventListener('se:search', show); addEventListener('keydown', key)
    return () => { removeEventListener('se:search', show); removeEventListener('keydown', key) }
  }, [])
  return used ? <Suspense fallback={null}><SearchPanel open={open} turn={turn} start={start} onClose={() => setOpen(false)} /></Suspense> : null
}
