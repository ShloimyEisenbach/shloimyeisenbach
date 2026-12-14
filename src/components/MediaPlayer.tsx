import { useEffect, useState } from 'react'
import { drivePreview, imageUrl, isDrive } from '@/lib/drive'
import { toEmbedUrl } from '@/lib/sanitize'
import { cn } from '@/lib/utils'

/** Reads a video's shape from its thumbnail so vertical clips get a vertical player. */
const FIXED: Record<string, number> = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9 }

export function useMediaRatio(media: string | null | undefined, embed: string | null | undefined, aspect?: string | null, fallback = 16 / 9) {
  const shorts = /youtube\.com\/shorts\//.test(embed || '') || /youtube\.com\/shorts\//.test(media || '')
  const fixed = aspect && FIXED[aspect]
  const [ratio, setRatio] = useState<number>(fixed || (shorts ? 9 / 16 : fallback))
  useEffect(() => {
    if (fixed) { setRatio(fixed); return }
    if (shorts) { setRatio(9 / 16); return }
    const drive = isDrive(media) ? media : isDrive(embed) ? embed : null
    const src = drive ? imageUrl(drive, 400) : null
    if (!src) return
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.onload = () => { if (img.naturalWidth && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight) }
    img.src = src
  }, [media, embed, shorts, fixed])
  return ratio
}

/**
 * A player that takes the real shape of the video (vertical, square or wide), fills the space it
 * can without cropping, and sits on a soft blurred backdrop made from its own poster frame.
 */
export function MediaPlayer({ media, embed, title, kind, aspect, maxHeight = '82svh', className }: { media?: string | null; embed?: string | null; title: string; kind?: string | null; aspect?: string | null; maxHeight?: string; className?: string }) {
  const src = toEmbedUrl(embed) ?? (isDrive(media) ? drivePreview(media) : null)
  const direct = !src && media && /\.(mp4|webm|mov)(\?|$)/i.test(media) ? media : null
  const ratio = useMediaRatio(media, embed, aspect)
  const poster = isDrive(media) ? imageUrl(media, 800) : isDrive(embed) ? imageUrl(embed, 800) : null
  const [loaded, setLoaded] = useState(false)
  if (kind === 'music' && src && !isDrive(media)) return <iframe src={src} title={title} className={cn('h-40 w-full rounded-[24px]', className)} allow="autoplay; encrypted-media" loading="lazy" />
  if (kind === 'document' && src) return <iframe src={src} title={title} className={cn('h-[82svh] w-full rounded-[24px] bg-white', className)} allow="fullscreen" loading="lazy" />
  if (!src && !direct) return null
  const vertical = ratio < 0.9
  return (
    <div className={cn('relative isolate grid place-items-center overflow-hidden rounded-[28px] bg-black', vertical ? 'py-0 sm:py-8' : '', className)}>
      {poster && <div aria-hidden className="absolute inset-0 -z-10 scale-125 bg-cover bg-center opacity-60 blur-3xl saturate-150" style={{ backgroundImage: `url("${poster}")` }} />}
      <div className={cn('relative w-full overflow-hidden bg-black shadow-[0_40px_120px_-30px_rgb(0_0_0/0.8)]', vertical && 'sm:rounded-[22px]')}
        style={{ aspectRatio: String(ratio), width: `min(100%, calc(${maxHeight} * ${ratio}))` }}>
        {poster && !loaded && <img src={poster} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />}
        {!loaded && <div aria-hidden className="absolute inset-0 grid place-items-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" /></div>}
        {direct
          ? <video src={direct} controls playsInline className="absolute inset-0 h-full w-full bg-black object-contain" onLoadedMetadata={() => setLoaded(true)} />
          : <iframe src={src!} title={title} className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={() => setLoaded(true)} />}
      </div>
    </div>
  )
}
