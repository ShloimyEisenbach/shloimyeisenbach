import { useEffect, useRef, useState } from 'react'
import { instagramEmbedUrl, instagramPermalink, instagramStartHeight, listenInstagramHeights } from '@/lib/instagram'
import { cn } from '@/lib/utils'
import { logEvent } from '@/lib/analytics'

/** An Instagram post or Reel in Instagram's own player, centred, sized to the post. */
export function InstagramEmbed({ url, title, className, maxWidth = 440 }: { url: string; title: string; className?: string; maxWidth?: number }) {
  const src = instagramEmbedUrl(url)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(maxWidth)
  const [loaded, setLoaded] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const [measured, setMeasured] = useState<number | null>(null)
  useEffect(() => { listenInstagramHeights() }, [])
  // Instagram reports the height its post needs; keep it so a resize never cuts the post off
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== 'https://www.instagram.com' || e.source !== frame.current?.contentWindow) return
      let d: unknown = e.data
      if (typeof d === 'string') { try { d = JSON.parse(d) } catch { return } }
      const h = Number((d as { type?: string; details?: { height?: number } })?.type === 'MEASURE' ? (d as { details?: { height?: number } }).details?.height : NaN)
      if (Number.isFinite(h) && h > 100 && h < 4000) setMeasured(Math.ceil(h))
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.min(maxWidth, el.clientWidth || maxWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [maxWidth])
  useEffect(() => { setLoaded(false); setMeasured(null) }, [src])
  if (!src) return null
  return (
    <div ref={box} className={cn('flex w-full flex-col items-center', className)}>
      <div className="relative w-full overflow-hidden rounded-[20px] bg-[var(--surface-2)] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]" style={{ maxWidth }}>
        {!loaded && <div aria-hidden className="absolute inset-0 grid place-items-center"><div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--fg)]/20 border-t-[var(--fg)]/70" /></div>}
        <iframe
          key={src}
          ref={frame}
          src={src}
          title={title}
          className="relative block w-full border-0"
          style={{ height: measured ?? instagramStartHeight(url, width) }}
          scrolling="no"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
          allowFullScreen
          loading="lazy"
          onLoad={() => { setLoaded(true); logEvent('play', title) }}
        />
      </div>
      <a href={instagramPermalink(url)!} target="_blank" rel="noopener noreferrer" className="mt-3 text-sm muted underline-offset-4 hover:underline">Open on Instagram</a>
    </div>
  )
}
