import { AnimatePresence, motion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useRef, useState } from 'react'
import { useMotionLevel } from '@/lib/appearance'
import { isDrive } from '@/lib/drive'
import type { ContentItem } from '@/lib/types'
import { SectionHead } from '../Blocks'
import { Cover } from '../Cover'
import { IconPlay } from '../Icons'
import { Lightbox } from '../Lightbox'
import { CREATIVE_LABELS } from './labels'

const coverOf = (c: ContentItem) => c.cover_url || (['photo', 'ai-art', 'design'].includes(c.subtype || '') || isDrive(c.media_url) ? c.media_url : isDrive(c.embed_url) ? c.embed_url : null)
const isVideo = (c: ContentItem) => c.subtype === 'video' || /youtu|vimeo|instagram\.com|drive\.google/.test(c.embed_url || '')

/** Two rows of real work sliding in opposite directions as you scroll; click any piece for the full-screen viewer. */
export function CreativeGallery({ items, title, subtitle }: { items: ContentItem[]; title: string; subtitle?: string }) {
  const m = useMotionLevel()
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const smooth = useSpring(p, { stiffness: 80, damping: 25, mass: 0.3 })
  const k = m.amount
  const x1 = useTransform(smooth, [0, 1], [`${-4 * k}%`, `${-32 * k}%`])
  const x2 = useTransform(smooth, [0, 1], [`${-30 * k}%`, `${-6 * k}%`])
  const [lb, setLb] = useState<number | null>(null)
  const [cursor, setCursor] = useState(false)
  const cx = useSpring(0, { stiffness: 500, damping: 40 }), cy = useSpring(0, { stiffness: 500, damping: 40 })

  // Fill both rows so they span the screen; repeating real work when there isn't much yet
  const half = Math.ceil(items.length / 2)
  const fill = (row: ContentItem[]) => { const out: ContentItem[] = []; while (row.length && out.length < 7) out.push(...row); return out.slice(0, Math.max(7, row.length)) }
  const row1 = fill(items.length > 3 ? items.slice(0, half) : items)
  const row2 = fill(items.length > 3 ? items.slice(half) : [...items].reverse())
  const open = (c: ContentItem) => setLb(items.indexOf(c))

  return (
    <section ref={ref} aria-label={title} className="relative overflow-hidden py-24"
      onPointerMove={(e) => { if (e.pointerType !== 'mouse') return; const r = ref.current!.getBoundingClientRect(); cx.set(e.clientX - r.left); cy.set(e.clientY - r.top); const over = !!(e.target as HTMLElement).closest('button[aria-label^="View"]'); if (over !== cursor) setCursor(over) }}
      onPointerLeave={() => setCursor(false)}>
      <div className="wrap"><SectionHead title={title} subtitle={subtitle} link="/studio" linkLabel="Open the studio" /></div>
      <div className="grid gap-4">
        <Row list={row1} x={x1} tall still={m.still} real={items.length} onOpen={open} />
        <Row list={row2} x={x2} still={m.still} real={items.length} onOpen={open} />
      </div>
      <AnimatePresence>
        {cursor && (
          <motion.div aria-hidden className="view-cursor pointer-events-none absolute left-0 top-0 z-10 -ml-11 -mt-11 hidden h-22 w-22 place-items-center rounded-full bg-white text-[13px] font-semibold text-black mix-blend-difference md:grid"
            style={{ x: cx, y: cy, width: 88, height: 88 }} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
            View
          </motion.div>
        )}
      </AnimatePresence>
      <Lightbox items={items.map((c) => ({ src: c.media_url || c.cover_url, embed: c.embed_url, title: c.title, caption: c.excerpt, type: c.subtype || undefined, aspect: c.media_aspect }))} index={lb} onIndex={setLb} />
    </section>
  )
}

function Row({ list, x, tall, still, real, onOpen }: { list: ContentItem[]; x: MotionValue<string>; tall?: boolean; still: boolean; real: number; onOpen: (c: ContentItem) => void }) {
return (
  <motion.ul className="flex w-max gap-4 px-4" style={still ? undefined : { x }}>
    {list.map((c, i) => (
      <li key={c.id + ':' + i} className={tall ? 'h-[clamp(220px,34vw,420px)]' : 'h-[clamp(180px,26vw,320px)]'}>
        <button onClick={() => onOpen(c)} aria-label={`View ${c.title}`} tabIndex={i >= real ? -1 : 0}
          className="group relative block h-full overflow-hidden rounded-[22px] md:cursor-none" style={{ aspectRatio: i % 3 === 0 ? '4/5' : i % 3 === 1 ? '3/2' : '1/1' }}>
          <div className="h-full w-full transition-transform duration-[1.1s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.06]"><Cover src={coverOf(c)} seed={c.slug} alt={c.title} /></div>
          {isVideo(c) && <span aria-hidden className="absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur ring-1 ring-white/30"><IconPlay width={14} height={14} /></span>}
          <span className="absolute inset-x-0 bottom-0 translate-y-2 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 text-left text-white opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
            <span className="block text-[12px] text-white/70">{CREATIVE_LABELS[c.subtype || 'other']}</span>
            <span className="block font-[590]">{c.title}</span>
          </span>
        </button>
      </li>
    ))}
  </motion.ul>
)
}
