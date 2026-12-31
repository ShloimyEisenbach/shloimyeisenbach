import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { enabledTools } from '@/lib/catalog'
import { useDialog } from '@/lib/dialog'
import { coverUrl } from '@/lib/drive'
import { useHome } from '@/lib/home'
import { buildIndex, searchIndex, siteDocs, type SearchDoc, type SimchaIndex } from '@/lib/search'
import { useSite } from '@/lib/site'
import { favoriteTools, recentTools } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { IconArrow, IconClose, IconInvite, IconPage, IconSearch } from './Icons'
import { getLenis } from './Shell'


export default function SearchPanel({ open, start, turn, onClose }: { open: boolean; start: string; /** Changes on every opening, so each one starts fresh */ turn: number; onClose: () => void }) {
  return <AnimatePresence>{open && <Panel key={turn} start={start} onClose={onClose} />}</AnimatePresence>
}

function Panel({ start, onClose }: { start: string; onClose: () => void }) {
  const { bundle } = useSite()
  const { search } = useHome()
  const nav = useNavigate()
  const id = useId()
  const dialog = useDialog<HTMLDivElement>(true, onClose)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState(start)
  const [active, setActive] = useState(0)
  // Simcha Studio's occasions and designs are fetched when the search opens; everything else is already here
  const [simcha, setSimcha] = useState<SimchaIndex | null>(null)
  useEffect(() => { let on = true; import('@/simcha/data').then((m) => m.loadSimcha()).then((d) => { if (on) setSimcha(d) }).catch(() => {}); return () => { on = false } }, [])
  const index = useMemo(() => buildIndex(siteDocs(bundle, simcha)), [bundle, simcha])
  const results = useMemo(() => searchIndex(index, q), [index, q])
  const typed = q.trim().length > 0

  const tools = enabledTools(bundle)
  const seen = [...new Set([...recentTools.get(), ...favoriteTools.get()])].map((s) => tools.find((t) => t.slug === s)).filter(Boolean).slice(0, 4) as typeof tools
  const recent: SearchDoc[] = seen.map((t) => ({ id: 'recent:' + t.slug, slug: t.slug, kind: 'Tool', title: t.title, text: t.description, path: '/tools/' + t.slug, glyph: t.glyph }))
  const rows = typed ? results : recent

  useEffect(() => { input.current?.focus(); getLenis()?.stop(); const o = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = o; getLenis()?.start() } }, [])
  useEffect(() => { setActive(0) }, [q])
  useEffect(() => { list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  const go = (d: SearchDoc) => { onClose(); nav(d.path) }
  const key = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (rows.length ? (a + 1) % rows.length : 0)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (rows.length ? (a - 1 + rows.length) % rows.length : 0)) }
    else if (e.key === 'Enter' && rows[active]) { e.preventDefault(); go(rows[active]) }
  }
  return (
    <motion.div className="no-print fixed inset-0 z-[210] flex flex-col sm:items-center sm:px-4 sm:pt-[11vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
      <div aria-hidden className="absolute inset-0 bg-black/45 sm:backdrop-blur-md" onClick={onClose} />
      <motion.div ref={dialog} role="dialog" aria-modal="true" aria-label="Search the site" data-clarity-mask="true"
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg)] sm:h-auto sm:max-h-[72vh] sm:max-w-[680px] sm:rounded-[26px] sm:shadow-[0_40px_120px_-20px_rgb(0_0_0/0.6)] sm:ring-1 sm:ring-[var(--line)]"
        initial={{ y: -10, scale: 0.985 }} animate={{ y: 0, scale: 1 }} exit={{ y: -6, scale: 0.99 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex shrink-0 items-center gap-3 border-b hairline px-4 pt-[env(safe-area-inset-top)] sm:px-6">
          <IconSearch className="shrink-0 muted" width={20} height={20} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} dir="auto" type="text" inputMode="search" enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false}
            role="combobox" aria-expanded={rows.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={rows[active] ? `${id}-${active}` : undefined}
            placeholder={search.placeholder} aria-label={search.placeholder} className="h-16 min-w-0 flex-1 bg-transparent text-[16.5px] tracking-[-0.015em] !outline-none placeholder:text-[var(--muted)] sm:text-[20px]" />
          {q && <button className="px-1 py-3 text-[14px] muted hover:text-[var(--fg)]" onClick={() => { setQ(''); input.current?.focus() }}>Clear</button>}
          <button className="grid h-11 w-11 shrink-0 place-items-center rounded-full muted hover:bg-[var(--surface-2)] hover:text-[var(--fg)]" onClick={onClose} aria-label="Close search"><IconClose /></button>
        </div>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-3" data-lenis-prevent>
          <p className="sr-only" role="status">{typed ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : ''}</p>
          {!typed && recent.length > 0 && <h2 className="px-3 pb-1 pt-3 text-[13px] muted">Your recent and favorite tools</h2>}
          <div id={id} role="listbox" aria-label={typed ? 'Results' : 'Recent and favorite tools'}>
            {rows.map((d, i) => (
              <div key={d.id} id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => go(d)}
                className={cn('flex min-h-[60px] cursor-pointer items-center gap-4 rounded-2xl px-3 py-2', i === active && 'bg-[var(--surface-2)]')}>
                <Thumb d={d} />
                <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[16px] font-[570] tracking-[-0.01em]">{d.title}</span><span dir="auto" className="block truncate text-[14px] muted">{d.text}</span></span>
                <span className="hidden shrink-0 text-[13px] muted sm:block">{d.kind}</span>
                <IconArrow className={cn('shrink-0 transition-opacity', i === active ? 'opacity-70' : 'opacity-0')} />
              </div>
            ))}
          </div>
          {typed && !results.length && (
            <div className="px-3 pt-6"><p className="text-[17px] font-[570]">Nothing matches <bdi>“{q.trim()}”</bdi> yet.</p><p className="mt-1 muted">Try fewer words, or start from one of these.</p></div>
          )}
          {(!typed || !results.length) && search.popular.length > 0 && (
            <div className="px-3 pb-3 pt-5">
              {!typed && <h2 className="mb-3 text-[13px] muted">People often look for</h2>}
              <ul className="flex flex-wrap gap-2">
                {search.popular.map((p) => <li key={p}><button dir="auto" className="min-h-11 rounded-full border hairline px-4 text-[15px] transition-colors hover:bg-[var(--surface-2)]" onClick={() => { setQ(p); input.current?.focus() }}>{p}</button></li>)}
              </ul>
            </div>
          )}
        </div>
        <div className="hidden shrink-0 justify-between border-t hairline px-6 py-3 text-[13px] muted sm:flex"><span>↑ ↓ to move, Enter to open</span><span dir="rtl" lang="he">אפשר לחפש גם בעברית · <span lang="yi">אויך אויף אידיש</span></span></div>
      </motion.div>
    </motion.div>
  )
}

function Thumb({ d }: { d: SearchDoc }) {
  const [bad, setBad] = useState(false)
  const box = 'grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-[var(--surface-2)] text-lg'
  if (d.image && !bad) return <span aria-hidden className={box}><img src={coverUrl(d.image, 640)!} alt="" referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-full w-full object-cover object-[50%_35%]" /></span>
  return <span aria-hidden className={box}>{d.glyph ?? (d.kind === 'Invitation' ? <IconInvite /> : <IconPage />)}</span>
}
