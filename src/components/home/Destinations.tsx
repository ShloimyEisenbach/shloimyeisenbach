import { imageUrl } from '@/lib/drive'
import { pick, useHome, type Destination, type DestinationKey } from '@/lib/home'
import { useContentOf } from '@/lib/site'
import type { ContentItem } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Cover } from '../Cover'
import { GoTo } from '../Hero'
import { IconArrow, IconPlay } from '../Icons'
import { ToolArt } from '../ToolArt'
import { coverOf, isVertical, isVideo } from './media'

/** The three places people come for. Each one fills the screen with the real thing, and all of it is a link. */
export function Destinations() {
  const shown = useHome().destinations.filter((d) => d.enabled)
  if (!shown.length) return null
  return (
    <section aria-label="Where to go">
      <ul className="grid lg:grid-cols-2">
        {shown.map((d, i) => <li key={d.key} className={cn('dest', `dest-${d.key}`, i === shown.length - 1 && shown.length % 2 === 1 && 'dest-wide')}><Panel d={d} /></li>)}
      </ul>
    </section>
  )
}

function Panel({ d }: { d: Destination }) {
  const Preview = PREVIEWS[d.key]
  return (
    <GoTo url={d.url} className="dest-link group">
      <span className="dest-words">
        <span role="heading" aria-level={2} className="h2 block">{d.title}</span>
        <span className="mt-4 block max-w-[27ch] text-[1.125rem] leading-[1.5] text-[var(--d-muted)] lg:text-[1.25rem]">{d.text}</span>
        <span className="dest-cta">{d.button}<IconArrow className="transition-transform duration-300 group-hover:translate-x-1" /></span>
      </span>
      <span aria-hidden className="dest-art">{d.image ? <img src={imageUrl(d.image, 1400)!} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /> : <Preview />}</span>
    </GoTo>
  )
}

const PREVIEWS: Record<DestinationKey, () => React.ReactNode> = { tools: ToolsArt, simcha: SimchaArt, work: WorkArt }

/* ── Free Tools: three of the objects, one of them close up ── */
function ToolsArt() {
  return <span className="art-objects">{['wheel', 'qr', 'countdown'].map((s) => <ToolArt key={s} slug={s} />)}</span>
}

/* ── Simcha Studio: finished designs in three languages, fanned like a hand of cards ── */
const FAN = ['kiddush-yi', 'bar-mitzvah-2', 'wedding-2', 'baby-boy-1', 'sheva-brachos-2']
function SimchaArt() {
  return <span className="art-fan">{FAN.map((s, i) => <img key={s} src={`/simcha/thumb/${s}.webp`} alt="" width={300} height={i ? 375 : 420} decoding="async" style={{ ['--i' as string]: i - 2, zIndex: 5 - Math.abs(i - 2) }} />)}</span>
}

/* ── Creative Work: covers of the real pieces ── */
function WorkArt() {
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
