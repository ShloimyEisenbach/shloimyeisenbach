import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { addressLine } from '@/lib/places'
import { QrImage } from '@/components/Qr'
import { fontFamily, hasHebrew } from '../fonts'
import { hebrewFont } from './hebrewFonts'
import { headingColor, SMALL, textBox, type Background } from './backgrounds'
import { dateText, doneText, isRtl, LABELS, type CountLang } from './labels'

export interface PhotoCardProps {
  c: { title: string; names: string; hebrew: string; message: string; date: string; time: string; tz: string; fg: string; accent: string; font: string; heFont: string; labels: CountLang; showSeconds: boolean; address: string }
  photo: Background
  parts: { days: number; hours: number; minutes: number; seconds: number; done: boolean }
  big?: boolean
  qrUrl?: string
  /** The Waze and Google Maps buttons: `under` when they sit below the picture on the page. */
  directions?: (under: boolean) => ReactNode
}

const MIN = 12.5 // smallest comfortable base size, in pixels

/**
 * A countdown over one of the photo backgrounds. The whole wide picture always shows, on phones too. The words are
 * sized to fill its empty area; on a small picture the message, date and place go under it, where they are easy to read.
 */
export function PhotoCard({ c, photo, parts, big, qrUrl, directions }: PhotoCardProps) {
  const card = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const units = useRef<HTMLDivElement>(null)
  const [missing, setMissing] = useState('')
  const [little, setLittle] = useState(false)

  const fit = () => {
    const el = card.current, a = area.current, w = words.current
    if (!el || !a || !w || !el.clientWidth || !el.clientHeight) return
    const small = el.clientWidth < SMALL
    setLittle(small)
    let box = textBox(photo, el.clientWidth, el.clientHeight, small)
    const place = () => { a.style.left = `${box.x}px`; a.style.top = `${box.y}px`; a.style.width = `${box.width}px`; a.style.height = `${box.height}px` }
    const fits = (size: number) => { w.style.fontSize = `${size}px`; return w.offsetHeight <= box.height + 0.5 && w.scrollWidth <= w.clientWidth + 0.5 && (units.current?.offsetWidth ?? 0) <= box.width + 0.5 }
    const largest = (lo: number) => {
      let hi = Math.max(lo, Math.min(box.width / 13, box.height / (small ? 8 : 10)))
      if (fits(hi)) return hi
      for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid }
      return lo
    }
    w.style.overflowWrap = 'normal'
    place()
    if (!fits(MIN)) {
      box = textBox(photo, el.clientWidth, el.clientHeight, true) // a lot of words: use the picture's full height
      place()
      if (!fits(MIN)) w.style.overflowWrap = 'anywhere'
    }
    const size = largest(fits(MIN) ? MIN : 7)
    w.style.fontSize = `${size}px`
  }
  const latest = useRef(fit); latest.current = fit

  const text = [photo.id, c.title, c.names, c.hebrew, c.message, c.date, c.time, c.tz, c.font, c.heFont, c.labels, c.showSeconds, c.address, parts.done, little, String(parts.days).length, big, qrUrl, !!directions].join('|')
  useLayoutEffect(() => { latest.current() }, [text])
  useLayoutEffect(() => {
    const o = new ResizeObserver(() => latest.current())
    if (card.current) o.observe(card.current)
    let on = true
    document.fonts?.ready.then(() => { if (on) latest.current() })
    const loaded = () => latest.current()
    document.fonts?.addEventListener?.('loadingdone', loaded)
    return () => { on = false; o.disconnect(); document.fonts?.removeEventListener?.('loadingdone', loaded) }
  }, [])

  const rtl = isRtl(c.labels), dir = rtl ? 'rtl' : 'ltr'
  const he = hebrewFont(c.heFont)
  // English letters in the chosen font, Hebrew letters beside them in the Hebrew one
  const [first] = fontFamily(c.font).split(', ')
  const ff = `${first}, ${he.text}`
  // Whole Hebrew lines use only the Hebrew font, upright: slanted or widely spaced Hebrew letters look broken
  const line = (t: string, show = false) => (hasHebrew(t) ? { fontFamily: show ? he.show : he.text, fontStyle: 'normal' } : undefined)
  const heNames = hasHebrew(c.names)
  const digits = photo.digitFont === 'sans-serif' ? '"Inter Variable", system-ui, sans-serif' : ff
  const head = headingColor(photo, c.fg, c.accent)
  const counts = [parts.days, parts.hours, parts.minutes, ...(c.showSeconds ? [parts.seconds] : [])]
  const small = 'max(11px, .82em)'
  // On a small picture a full "SECONDS" would be too tiny to read
  const short = ['DAYS', 'HOURS', 'MIN', 'SEC']
  const when = dateText(c, c.labels), where = addressLine(c.address)

  const picture = (
    <div ref={card} data-photo={photo.id} className={cn('relative isolate w-full overflow-hidden text-center', big ? 'max-h-full' : 'rounded-[18px] @2xl:rounded-[28px]')} style={{ aspectRatio: '16 / 9', backgroundColor: photo.fallback, color: c.fg, fontFamily: ff, ...(big ? { maxWidth: 'calc(100cqh * 16 / 9)' } : {}) }}>
      {missing !== photo.id && <>
        {/* The small picture shows at once while the full one loads */}
        <img src={photo.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: photo.backgroundPosition }} onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
        <img key={photo.id} src={photo.image} alt="" aria-hidden fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: photo.backgroundPosition }} onError={() => setMissing(photo.id)} />
      </>}
      <div ref={area} data-area className="absolute flex items-center justify-center">
        <div ref={words} data-words className="w-full leading-[1.3]">
          {c.hebrew && <div dir="rtl" style={{ fontFamily: he.show, color: head, fontSize: `${1.3 * he.size}em`, lineHeight: 1.25 }}>{c.hebrew}</div>}
          {c.title && <div dir="auto" className={cn('text-balance font-medium', !hasHebrew(c.title) && 'tracking-[0.14em]')} style={{ color: head, ...(hasHebrew(c.title) ? { fontSize: '1.1em' } : { fontSize: 'max(9px, .82em)' }), ...line(c.title) }}>{c.title.toUpperCase()}</div>}
          {c.names && <div dir="auto" className="text-balance leading-[1.12]" style={{ ...line(c.names, true), fontSize: `${(heNames ? (little ? 2.4 : 2.8) * he.size : (c.font === 'script' ? 3 : 2.5) * (little ? 0.84 : 1)) * (c.names.length > 28 ? 0.72 : 1)}em`, marginTop: '.12em' }}>{c.names}</div>}
          <div aria-hidden className="mx-auto my-[.4em] h-px @2xl:my-[.7em]" style={{ width: '4em', background: c.accent }} />
          {parts.done ? (
            <div dir={dir} className="leading-[1.15]" style={{ ...line(doneText(c.labels), true), fontSize: '2.3em', marginBlock: '.35em' }}>{doneText(c.labels)}</div>
          ) : <>
            <p className="sr-only">{`${parts.days} days, ${parts.hours} hours and ${parts.minutes} minutes to go`}</p>
            <div aria-hidden dir={dir} data-units ref={units} className="relative left-1/2 flex w-max -translate-x-1/2 justify-center gap-[.3em] @2xl:gap-[1em]">
              {counts.map((n, i) => (
                <div key={i} style={{ minWidth: '3.4em' }}>
                  <div className="font-semibold leading-none tabular-nums tracking-[-0.02em]" style={{ fontFamily: digits, fontSize: little ? '2.3em' : '2.7em' }}>{String(n).padStart(i === 0 ? 1 : 2, '0')}</div>
                  <div className={cn('mt-[.3em] @2xl:mt-[.45em]', !rtl && 'tracking-[0.06em]')} style={{ fontFamily: rtl ? he.text : digits, fontSize: rtl ? 'max(10px, .95em)' : 'max(9px, .68em)' }}>
                    {rtl ? LABELS[c.labels][i] : <><span className="@2xl:hidden">{short[i]}</span><span className="hidden @2xl:inline">{LABELS.en[i].toUpperCase()}</span></>}
                  </div>
                </div>
              ))}
            </div>
          </>}
          <div className="hidden @2xl:block">
            {c.message && <div dir="auto" className="text-balance italic" style={{ marginTop: '.8em', fontSize: hasHebrew(c.message) ? '1.2em' : '1.05em', ...line(c.message) }}>{c.message}</div>}
            <div dir={dir} style={{ fontSize: rtl ? 'max(12px, .95em)' : small, ...(rtl ? { fontFamily: he.text } : {}), marginTop: c.message ? '.3em' : '.9em' }}>{when}</div>
            {where && <div dir="auto" className="font-medium [overflow-wrap:anywhere]" style={{ fontSize: hasHebrew(c.address) ? 'max(12px, .95em)' : small, ...line(c.address), marginTop: '.3em' }}>{where}</div>}
            {directions?.(false)}
            {qrUrl && <div className="mt-3 flex justify-center"><QrImage text={qrUrl} size={84} className="rounded-md bg-white p-1" /></div>}
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className={cn('@container relative', big ? 'grid h-full w-full justify-items-center overflow-x-hidden overflow-y-auto [align-items:safe_center]' : 'w-full')} style={big ? { containerType: 'size', background: photo.fallback } : undefined}>
      {/* Full screen: the space around the picture continues its colors */}
      {big && missing !== photo.id && <img src={photo.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-3xl" />}
      <div className="relative grid w-full justify-items-center">
        {picture}
        <div data-under className="grid w-full justify-items-center gap-1.5 px-4 pt-5 text-center text-base leading-snug @2xl:hidden" style={{ fontFamily: ff, ...(big ? { color: c.fg } : {}) }}>
          {c.message && <div dir="auto" className="text-balance text-lg italic" style={line(c.message)}>{c.message}</div>}
          <div dir={dir} style={rtl ? { fontFamily: he.text } : undefined}>{when}</div>
          {where && <div dir="auto" className="font-medium [overflow-wrap:anywhere]" style={line(c.address)}>{where}</div>}
          {directions?.(!big)}
        </div>
      </div>
    </div>
  )
}
