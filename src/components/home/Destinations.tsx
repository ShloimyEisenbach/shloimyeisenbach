import { useEffect, useRef, useState } from 'react'
import { useMotionLevel } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { imageUrl } from '@/lib/drive'
import { pick, useHome, type Destination, type DestinationKey } from '@/lib/home'
import { useContentOf, useSite } from '@/lib/site'
import type { ContentItem } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Cover } from '../Cover'
import { useOnScreen } from '../fx'
import { GoTo } from '../Hero'
import { IconArrow, IconPlay } from '../Icons'
import { coverOf, isVertical, isVideo } from './media'

/** The three places people come for, as one wide object. Each one shows the real thing, and all of it is a link. */
export function Destinations() {
  const { destinations } = useHome()
  const shown = destinations.filter((d) => d.enabled)
  const ref = useRef<HTMLElement>(null)
  const on = useOnScreen(ref, '80px')
  if (!shown.length) return null
  return (
    <section ref={ref} aria-label="Where to go" className="wrap">
      <ul className={cn('destinations grid gap-3 lg:gap-0 lg:overflow-hidden lg:rounded-[32px]', shown.length === 3 && 'lg:grid-cols-3', shown.length === 2 && 'lg:grid-cols-2')} data-live={on || undefined}>
        {shown.map((d) => <li key={d.key} className={cn('dest', `dest-${d.key}`)}><Panel d={d} on={on} /></li>)}
      </ul>
    </section>
  )
}

function Panel({ d, on }: { d: Destination; on: boolean }) {
  const Preview = PREVIEWS[d.key]
  return (
    <GoTo url={d.url} className="dest-link group">
      <span className="relative z-10 block p-6 pb-0 sm:p-8 sm:pb-0">
        <span role="heading" aria-level={2} className="block text-[clamp(1.75rem,2.5vw,2.3rem)] font-[630] leading-[1.05] tracking-[-0.045em]">{d.title}</span>
        <span className="mt-2.5 block max-w-[31ch] text-[16px] leading-[1.45] text-[var(--d-muted)]">{d.text}</span>
        <span className="dest-cta">{d.button}<IconArrow className="transition-transform duration-300 group-hover:translate-x-1" /></span>
      </span>
      <span aria-hidden className="dest-art">{d.image ? <img src={imageUrl(d.image, 1000)!} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /> : <Preview on={on} />}</span>
    </GoTo>
  )
}

const PREVIEWS: Record<DestinationKey, (p: { on: boolean }) => React.ReactNode> = { tools: ToolsArt, simcha: SimchaArt, work: WorkArt }

/* ── Free Tools: the wheel, the countdown and a QR code that really scans ── */
const NAMES = ['Rivka', 'Moshe', 'Chana', 'Yossi', 'Leah', 'Dovid', 'Miriam', 'Shmuel']
const TONES = ['#f5f5f7', '#c9ccd1', '#8e9198', '#3a3c41', '#e2e4e8', '#a6aab1', '#5d6067', '#1d1e21']
const DARK = new Set(['#3a3c41', '#5d6067', '#1d1e21'])

function ToolsArt({ on }: { on: boolean }) {
  const { bundle } = useSite()
  const have = new Set(enabledTools(bundle).map((t) => t.slug))
  return (
    <>
      {have.has('wheel') && (
        <span className="art-wheel">
          <svg viewBox="-100 -100 200 200" className="art-spin block h-full w-full">
            {NAMES.map((n, i) => { const a = (i * Math.PI) / 4, b = a + Math.PI / 4; return (
              <g key={n}><path d={`M0 0L${97 * Math.cos(a)} ${97 * Math.sin(a)}A97 97 0 0 1 ${97 * Math.cos(b)} ${97 * Math.sin(b)}Z`} fill={TONES[i]} />
                <text transform={`rotate(${i * 45 + 22.5}) translate(86 0)`} textAnchor="end" dominantBaseline="middle" fontSize="12.5" fontWeight="600" fill={DARK.has(TONES[i]) ? '#fff' : '#000'}>{n}</text></g>) })}
            <circle r="11" fill="#000" stroke="#fff" strokeWidth="2" />
          </svg>
          <span className="art-pointer" />
        </span>
      )}
      {have.has('qr') && <img src="/home/qr-tools.svg" alt="" width={104} height={104} className="art-qr" />}
      {have.has('countdown') && <Countdown on={on} />}
    </>
  )
}

/** A sample countdown, always 42 days out, ticking like the real tool. */
function Countdown({ on }: { on: boolean }) {
  const m = useMotionLevel()
  const [end] = useState(() => Date.now() + (42 * 24 + 7) * 3600_000 - 1)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { if (!on || m.still) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [on, m.still])
  const s = Math.max(0, Math.floor((end - now) / 1000))
  const parts: [number, string][] = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hours'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']]
  return (
    <span className="art-count">
      <span className="block text-[12.5px] opacity-70">Chana & Moshe’s wedding</span>
      <span className="mt-1.5 flex gap-4">{parts.map(([n, l]) => <span key={l} className="w-[2.4ch] text-[clamp(1.5rem,2vw,1.9rem)] font-[620] leading-none tracking-[-0.05em] tabular-nums">{String(n).padStart(2, '0')}<span className="mt-1.5 block text-[11px] font-normal tracking-normal opacity-65">{l}</span></span>)}</span>
    </span>
  )
}

/* ── Simcha Studio: finished designs in three languages, fanned like a hand of cards ── */
const FAN = ['kiddush-yi', 'bar-mitzvah-2', 'wedding-2', 'baby-boy-1', 'sheva-brachos-2']
function SimchaArt(_: { on: boolean }) {
  return <span className="art-fan">{FAN.map((s, i) => <img key={s} src={`/simcha/thumb/${s}.webp`} alt="" width={300} height={i ? 375 : 420} decoding="async" style={{ ['--i' as string]: i - 2, zIndex: 5 - Math.abs(i - 2) }} />)}</span>
}

/* ── Creative Work: covers of the real pieces ── */
function WorkArt(_: { on: boolean }) {
  const { featured_work } = useHome()
  const all = useContentOf('creative')
  const items = pick(featured_work, all, [...all].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(!!coverOf(b)) - Number(!!coverOf(a)))).slice(0, 3)
  return <span className="art-reel">{items.map((c) => <Frame key={c.id} c={c} />)}</span>
}
function Frame({ c }: { c: ContentItem }) {
  return (
    <span className={cn('art-frame', isVertical(c) ? 'aspect-[9/16]' : 'aspect-video')}>
      <Cover src={coverOf(c)} seed={c.slug} />
      {isVideo(c) && <span className="absolute bottom-3 left-3 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white"><IconPlay width={14} height={14} fill="currentColor" /></span>}
    </span>
  )
}
