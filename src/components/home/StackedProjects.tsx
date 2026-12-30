import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { imageUrl, isDrive } from '@/lib/drive'
import type { Project } from '@/lib/types'
import { cn, formatDate } from '@/lib/utils'
import { projectStatus, SectionHead } from '../Blocks'
import { Cover } from '../Cover'
import { useOnScreen } from '../fx'
import { projectCover } from './media'
import { Magnetic } from '../motion'

function hue(seed: string) { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360 }
/** Stacking needs room for a whole card; on short screens the cards simply scroll. */
function useTall() {
  const q = '(min-height: 640px)'
  const [ok, set] = useState(() => typeof window === 'undefined' || window.matchMedia(q).matches)
  useEffect(() => { const mq = window.matchMedia(q); const on = () => set(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on) }, [])
  return ok
}
const isVideoFile = (u?: string | null) => !!u && /\.(mp4|webm|mov)(\?|$)/i.test(u)

/** Projects as a deck: each card pins, the next rises over it, the one beneath settles back, dims and softens. */
export function StackedProjects({ projects, title, subtitle }: { projects: Project[]; title: string; subtitle?: string }) {
  const m = useMotionLevel()
  const deck = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: deck, offset: ['start start', 'end end'] })
  const [active, setActive] = useState(0)
  const n = projects.length
  useMotionValueEvent(scrollYProgress, 'change', (v) => setActive(Math.max(0, Math.min(n - 1, Math.round(v * (n - 1))))))
  const tall = useTall()
  const stack = !m.still && tall
  const h = hue(projects[active]?.slug || '')
  return (
    <section className="relative py-16" aria-label={title}>
      <div className="wrap"><SectionHead title={title} subtitle={subtitle} link="/projects" linkLabel="All projects" /></div>
      <div ref={deck} className="relative">
        {stack && (
          <div aria-hidden className="pointer-events-none sticky top-0 -mb-[100svh] h-[100svh] overflow-hidden">
            <div className="absolute inset-0 transition-[background] duration-1000" style={{ background: `radial-gradient(50% 45% at 50% 55%, hsl(${h} 45% 55% / 0.22), transparent 70%)` }} />
          </div>
        )}
        {projects.map((p, i) => <Card key={p.id} p={p} i={i} n={n} last={i === n - 1} stack={stack} lite={m.lite} />)}
      </div>
    </section>
  )
}

function Card({ p, i, n, last, stack, lite }: { p: Project; i: number; n: number; last: boolean; stack: boolean; lite: boolean }) {
  const wrap = useRef<HTMLDivElement>(null)
  // 0 while this card is on top → 1 once the next card has fully covered it
  const { scrollYProgress: q } = useScroll({ target: wrap, offset: ['start start', 'end start'] })
  const scale = useTransform(q, [0, 1], [1, last ? 1 : 0.9])
  const filter = useTransform(q, (v) => (last ? 'none' : `brightness(${1 - v * 0.55})${lite ? '' : ` blur(${v * 6}px)`}`))
  const rise = useScroll({ target: wrap, offset: ['start end', 'start start'] }).scrollYProgress
  const y = useTransform(rise, [0, 1], [i === 0 ? 0 : 60, 0])
  const h = hue(p.slug)
  return (
    <div ref={wrap} className={stack ? 'h-[100svh]' : 'py-4'}>
      <motion.article style={stack ? { scale, filter, y } : undefined}
        className={cn('wrap origin-top', stack && 'sticky top-[clamp(72px,12vh,140px)]')}>
        <div className="tile relative grid overflow-hidden rounded-[36px] md:min-h-[min(72svh,640px)] md:grid-cols-[1.25fr_1fr]"
          style={{ boxShadow: `0 40px 120px -40px hsl(${h} 40% 40% / 0.45)` }}>
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(70% 90% at 0% 0%, hsl(${h} 40% 60% / 0.16), transparent 60%)` }} />
          <div className="relative flex items-center justify-center p-5 md:p-10">
            <Device p={p} />
          </div>
          <div className="relative flex flex-col justify-center gap-4 p-7 pt-0 md:p-12 md:pl-4">
            <div className="flex items-center gap-2 text-[13px] muted">
              <span className={cn('h-1.5 w-1.5 rounded-full', p.status_label === 'live' ? 'bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400' : 'bg-[var(--faint)]')} />
              {projectStatus(p)}{p.launch_date && <span>· {formatDate(p.launch_date, { year: 'numeric', month: 'short' })}</span>}
              {n > 1 && <span className="ml-auto shrink-0 tabular-nums" aria-label={`Project ${i + 1} of ${n}`}><span className="font-medium text-[var(--fg)]">{String(i + 1).padStart(2, '0')}</span> / {String(n).padStart(2, '0')}</span>}
            </div>
            <h3 className="text-[clamp(1.9rem,3.6vw,3.2rem)] font-[630] leading-[1] tracking-[-0.045em]">{p.title}</h3>
            <p className="max-w-md text-[1.05rem] leading-relaxed muted line-clamp-4">{p.summary}</p>
            {p.technologies.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Technologies">
                {p.technologies.slice(0, 6).map((t) => <li key={t} className="rounded-full border hairline px-3 py-1 text-[12px] muted">{t}</li>)}
              </ul>
            )}
            <div className="mt-3"><Magnetic><Link to={`/projects/${p.slug}`} className="btn btn-primary">View project <span aria-hidden>→</span></Link></Magnetic></div>
          </div>
        </div>
      </motion.article>
    </div>
  )
}

/** A browser-window device frame showing the project's screenshot, or its demo video (muted, plays only on screen). */
function Device({ p }: { p: Project }) {
  const frame = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const on = useOnScreen(frame)
  const vid = isVideoFile(p.video_url) && !isDrive(p.video_url) ? p.video_url : null
  useEffect(() => { const v = video.current; if (!v) return; if (on) v.play().catch(() => {}); else v.pause() }, [on])
  const shot = projectCover(p)
  let host = ''
  try { host = p.external_url ? new URL(p.external_url).host : '' } catch { /* */ }
  return (
    <div ref={frame} className="w-full max-w-[640px] overflow-hidden rounded-[18px] bg-[#0b0b0d] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.7)] ring-1 ring-white/10">
      <div className="flex h-8 items-center gap-1.5 border-b border-white/10 bg-gradient-to-b from-[#2a2b2f] to-[#1b1c1f] px-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="mx-auto h-5 w-1/2 truncate rounded-md bg-white/5 px-2 text-center text-[11px] leading-5 text-white/40">{host || p.slug}</span>
      </div>
      <div className="aspect-[16/10] overflow-hidden">
        {vid ? <video ref={video} src={vid} poster={shot ? imageUrl(shot, 1400) ?? undefined : undefined} muted loop playsInline preload="none" className="h-full w-full object-cover" aria-label={`${p.title} demo`} />
          : <Cover src={shot} seed={p.slug} alt={`${p.title} screenshot`} className="transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] hover:scale-[1.03]" />}
      </div>
    </div>
  )
}
