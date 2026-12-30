import { AnimatePresence, motion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { useSite } from '@/lib/site'
import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, type ToolCategory } from '@/tools/registry'
import { IconSearch } from '../Icons'
import { CountUp } from '../fx'
import { RevealText, RiseIn, Tilt } from '../motion'

type Tool = ReturnType<typeof enabledTools>[number]

export function ToolboxSection({ title, subtitle }: { title: string; subtitle?: string }) {
  const { bundle } = useSite()
  const tools = enabledTools(bundle)
  const m = useMotionLevel()
  const showStage = !m.still && tools.length > 3
  return (
    <section id="toolbox" aria-label={title} className="relative">
      {showStage && <Stage tools={tools} title={title} />}
      <Explorer tools={tools} title={title} subtitle={subtitle} popular={bundle.popular_tools ?? []} headline={!showStage} />
    </section>
  )
}

/** Pinned scene: a glowing toolbox; the tools emerge, spread, turn gently and settle into a grid. */
function Stage({ tools, title }: { tools: Tool[]; title: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const [size, setSize] = useState({ w: 1200, h: 800 })
  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const list = tools.slice(0, 24)
  const cols = size.w >= 1100 ? 8 : size.w >= 800 ? 6 : size.w >= 480 ? 5 : 4
  const rows = Math.ceil(list.length / cols)
  const cellW = Math.min(150, (size.w - 40) / cols), cellH = Math.min(150, Math.max(size.w < 800 ? 128 : 0, (size.h * 0.62) / rows))
  const centerGlow = useTransform(p, [0, 0.15, 0.6, 0.78], [0.4, 1, 1, 0])
  const centerScale = useTransform(p, [0, 0.2, 0.6, 0.78], [0.7, 1, 1, 0.4])
  const headOpacity = useTransform(p, [0.7, 0.82], [0, 1])
  const headY = useTransform(p, [0.7, 0.82], [30, 0])
  return (
    <div ref={ref} className="relative h-[280vh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_40%_at_50%_50%,color-mix(in_srgb,var(--accent-2)_16%,transparent),transparent_70%)]" />
        <motion.div className="absolute inset-x-0 top-[12vh] text-center" style={{ opacity: headOpacity, y: headY }}>
          <h2 className="text-[clamp(2rem,4.4vw,3.6rem)] font-[630] tracking-[-0.045em]">{title}</h2>
          <p className="mt-2 muted"><CountUp value={tools.length} /> free tools. Tap one to open it.</p>
        </motion.div>
        <div ref={box} className="absolute inset-x-0 bottom-[6vh] top-[22vh]">
          {/* the toolbox */}
          <motion.div aria-hidden className="absolute left-1/2 top-1/2 grid h-28 w-28 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[32px] bg-gradient-to-b from-[#f2f3f5] to-[#8e939b] text-black shadow-[0_0_80px_20px_color-mix(in_srgb,var(--accent-2)_45%,transparent)]"
            style={{ opacity: centerGlow, scale: centerScale }}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z" /><path d="M8 9V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3" /><path d="M3 13h18" /><path d="M10 13v2h4v-2" /></svg>
          </motion.div>
          {list.map((t, i) => {
            const col = i % cols, row = Math.floor(i / cols)
            const inRow = row === rows - 1 ? list.length - row * cols : cols
            const gx = (col - (inRow - 1) / 2) * cellW, gy = (row - (rows - 1) / 2) * cellH
            const ring = i % 2 ? 0.62 : 1, ang = (i / list.length) * Math.PI * 2
            const rx = Math.cos(ang) * size.w * 0.36 * ring, ry = Math.sin(ang) * size.h * 0.4 * ring
            return <StageItem key={t.slug} t={t} p={p} i={i} n={list.length} grid={[gx, gy]} orbit={[rx, ry]} cellW={cellW} />
          })}
        </div>
        <motion.a href="#all-tools" className="btn btn-ghost btn-sm absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap" style={{ opacity: headOpacity }}>Search all tools ↓</motion.a>
      </div>
    </div>
  )
}

function StageItem({ t, p, i, n, grid, orbit, cellW }: { t: Tool; p: MotionValue<number>; i: number; n: number; grid: [number, number]; orbit: [number, number]; cellW: number }) {
  const d = (i / n) * 0.12 // stagger
  const x = useTransform(p, (v) => {
    const emerge = Math.min(1, Math.max(0, (v - d) / 0.25)), settle = ease(Math.min(1, Math.max(0, (v - 0.5) / 0.28)))
    const spin = (v - 0.2) * 0.9 * (1 - settle)
    const ox = orbit[0] * Math.cos(spin) - orbit[1] * Math.sin(spin)
    return ox * easeOut(emerge) * (1 - settle) + grid[0] * settle
  })
  const y = useTransform(p, (v) => {
    const emerge = Math.min(1, Math.max(0, (v - d) / 0.25)), settle = ease(Math.min(1, Math.max(0, (v - 0.5) / 0.28)))
    const spin = (v - 0.2) * 0.9 * (1 - settle)
    const oy = orbit[0] * Math.sin(spin) + orbit[1] * Math.cos(spin)
    return oy * easeOut(emerge) * (1 - settle) + grid[1] * settle + Math.sin(v * 12 + i) * 8 * (1 - settle)
  })
  const scale = useTransform(p, [d, d + 0.2], [0.2, 1])
  const opacity = useTransform(p, [d, d + 0.12], [0, 1])
  const rotate = useTransform(p, [0, 0.5, 0.78], [-40 + (i % 5) * 20, (i % 3 - 1) * 12, 0])
  const label = useTransform(p, [0.74, 0.86], [0, 1])
  return (
    <motion.div className="absolute left-1/2 top-1/2" style={{ x, y, scale, opacity }}>
      <Link to={`/tools/${t.slug}`} className="group -mt-8 flex flex-col items-center gap-2" style={{ width: cellW, marginLeft: -cellW / 2 }}>
        <motion.span style={{ rotate }} className="tile grid h-14 w-14 place-items-center rounded-[18px] text-xl transition-transform duration-300 group-hover:scale-110 group-hover:shadow-[0_0_30px_color-mix(in_srgb,var(--accent-2)_50%,transparent)]" aria-hidden>{t.glyph}</motion.span>
        <FitLabel opacity={label} width={cellW}>{t.title}</FitLabel>
      </Link>
    </motion.div>
  )
}
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/** Search, categories, featured, recently added and most-used — every tool reachable straight away. */
function Explorer({ tools, title, subtitle, popular, headline }: { tools: Tool[]; title: string; subtitle?: string; popular: string[]; headline: boolean }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ToolCategory | 'all'>('all')
  const cats = (Object.keys(CATEGORY_LABELS) as ToolCategory[]).filter((c) => tools.some((t) => t.category === c))
  const filtering = !!q || cat !== 'all'
  const results = useMemo(() => tools.filter((t) => (cat === 'all' || t.category === cat) && (!q || (t.title + ' ' + t.description + ' ' + t.keywords.join(' ')).toLowerCase().includes(q.toLowerCase()))), [tools, q, cat])
  const featured = tools.filter((t) => t.featured).slice(0, 4)
  const recent = tools.filter((t) => t.added).sort((a, b) => (b.added || '').localeCompare(a.added || '')).slice(0, 3)
  const top = popular.map((s) => tools.find((t) => t.slug === s)).filter(Boolean).slice(0, 5) as Tool[]
  return (
    <div id="all-tools" className="wrap scroll-mt-24 py-24">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          {headline ? <RevealText text={title} className="h2" /> : <h2 className="h2">Find a tool</h2>}
          <p className="mt-3 max-w-xl text-[1.05rem] muted">{subtitle || 'Free for everyone.'} <CountUp value={tools.length} /> tools, no sign-up, and your files stay on your device.</p>
        </div>
        <Link to="/tools" className="btn btn-ghost btn-sm">Open the toolbox</Link>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <label className="relative block md:w-80">
          <IconSearch className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools" aria-label="Search tools" className="input !rounded-full !pl-11" />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
          <button className="chip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
          {cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{CATEGORY_LABELS[c]}</button>)}
        </div>
      </div>
      <AnimatePresence mode="wait">
        {filtering ? (
          <motion.div key="results" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((t) => <ToolRow key={t.slug} t={t} />)}
            {!results.length && <p className="py-10 muted" data-clarity-mask="true">No tool matches “{q}”. Try “pdf”, “wedding” or “qr”.</p>}
          </motion.div>
        ) : (
          <motion.div key="shelves" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-12">
            {featured.length > 0 && (
              <div>
                <h3 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] muted">Featured</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                  {featured.map((t, i) => (
                    <RiseIn key={t.slug} i={i}><Tilt max={5} className="h-full rounded-[26px]">
                      <Link to={`/tools/${t.slug}`} className="tile group flex h-full min-h-[200px] flex-col justify-between overflow-hidden rounded-[26px] p-6">
                        <span aria-hidden className="chrome-text text-[3.4rem] font-[650] leading-none transition-transform duration-500 group-hover:-translate-y-1">{t.glyph}</span>
                        <span><span className="block text-[17px] font-[600] tracking-[-0.015em]">{t.title}</span><span className="mt-1 block text-[14px] leading-snug muted line-clamp-2">{t.description}</span></span>
                      </Link>
                    </Tilt></RiseIn>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-12 md:grid-cols-2">
              {top.length > 0 && <Shelf title="Most used this month" tools={top} ranked />}
              {recent.length > 0 && <Shelf title="Recently added" tools={recent} />}
            </div>
            <div>
              <h3 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] muted">Every tool</h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{tools.map((t) => <ToolRow key={t.slug} t={t} />)}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Shelf({ title, tools, ranked }: { title: string; tools: Tool[]; ranked?: boolean }) {
  return (
    <div>
      <h3 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] muted">{title}</h3>
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-1">
        {tools.map((t, i) => (
          <li key={t.slug}><Link to={`/tools/${t.slug}`} className="group flex items-center gap-4 rounded-2xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-2)]">
            {ranked && <span className="w-6 text-right text-sm tabular-nums muted">{i + 1}</span>}
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-lg">{t.glyph}</span>
            <span className="min-w-0"><span className="block font-medium">{t.title}</span><span className="block truncate text-sm muted">{t.description}</span></span>
          </Link></li>
        ))}
      </ol>
    </div>
  )
}

function ToolRow({ t }: { t: Tool }) {
  return (
    <Link to={`/tools/${t.slug}`} className={cn('group flex items-center gap-4 rounded-2xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-2)]')}>
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-lg transition-transform duration-300 group-hover:scale-110">{t.glyph}</span>
      <span className="min-w-0"><span className="block font-medium">{t.title}</span><span className="block text-sm muted">{CATEGORY_LABELS[t.category]}</span></span>
    </Link>
  )
}

/** Tool name under its icon: if a word is too wide for the space (small phones, large phone text), the text shrinks a little instead of colliding. */
function FitLabel({ children, opacity, width }: { children: string; opacity: MotionValue<number>; width: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.fontSize = ''
    const base = parseFloat(getComputedStyle(el).fontSize)
    let size = base
    while (el.scrollWidth > el.clientWidth + 1 && size > base * 0.7) { size -= 0.5; el.style.fontSize = `${size}px` }
  }, [children, width])
  return <motion.span ref={ref} style={{ opacity }} className="line-clamp-2 w-full px-1 text-center text-[12px] font-medium leading-tight [hyphens:manual]">{children}</motion.span>
}
