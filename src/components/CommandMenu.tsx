import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { buildCatalog, searchCatalog } from '@/lib/catalog'
import { useSite } from '@/lib/site'
import { IconSearch } from './Icons'
import { cn } from '@/lib/utils'

export function useCommandMenu() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) }
    }
    const openEvt = () => setOpen(true)
    window.addEventListener('keydown', on)
    window.addEventListener('se:command', openEvt)
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('se:command', openEvt) }
  }, [])
  return { open, setOpen }
}

export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { bundle } = useSite()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const all = useMemo(() => buildCatalog(bundle), [bundle])
  const results = useMemo(() => searchCatalog(all, q).slice(0, 40), [all, q])

  useEffect(() => { if (open) { setQ(''); setActive(0); setTimeout(() => input.current?.focus(), 30) } }, [open])
  useEffect(() => setActive(0), [q])
  useEffect(() => { list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  const go = (path: string) => { onClose(); if (/^https?:/.test(path)) window.open(path, '_blank', 'noopener'); else nav(path) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter' && results[active]) go(results[active].path)
    else if (e.key === 'Escape') onClose()
  }
  let lastGroup = ''
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal aria-label="Search the site" onKeyDown={onKey}
            className="glass relative w-full max-w-xl overflow-hidden rounded-[22px] shadow-2xl"
            initial={{ scale: 0.96, y: -8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: -6 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
            <div className="flex items-center gap-3 border-b hairline px-5">
              <IconSearch className="shrink-0 opacity-60" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages, projects, tools…" aria-label="Search"
                className="h-14 w-full bg-transparent text-[17px] outline-none placeholder:text-[var(--faint)]" role="combobox" aria-expanded aria-controls="cmd-list" aria-activedescendant={`cmd-${active}`} />
              <kbd className="hidden text-xs muted sm:block">esc</kbd>
            </div>
            <div ref={list} id="cmd-list" role="listbox" className="max-h-[52vh] overflow-y-auto p-2" data-lenis-prevent>
              {results.length === 0 && <p className="px-4 py-8 text-center muted">Nothing matches “{q}”. Try a tool name like “countdown” or “pdf”.</p>}
              {results.map((r, i) => {
                const header = r.group !== lastGroup ? (lastGroup = r.group) : null
                return (
                  <div key={r.id}>
                    {header && <div className="px-3 pb-1 pt-3 text-xs font-medium muted">{header}</div>}
                    <button id={`cmd-${i}`} data-i={i} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => go(r.path)}
                      className={cn('flex w-full items-baseline gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', i === active && 'bg-[var(--surface-2)]')}>
                      <span className="font-medium">{r.title}</span>
                      <span className="truncate text-sm muted">{r.subtitle}</span>
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="flex justify-between border-t hairline px-5 py-2.5 text-xs muted"><span>↑↓ to move · enter to open</span><span>⌘K anywhere</span></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
