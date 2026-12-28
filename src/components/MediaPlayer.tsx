import { useEffect, useState } from 'react'
import { drivePreview, driveStream, imageUrl, isDrive } from '@/lib/drive'
import { toEmbedUrl } from '@/lib/sanitize'
import { cn } from '@/lib/utils'
import { logEvent } from '@/lib/analytics'
import { isInstagram } from '@/lib/instagram'
import { InstagramEmbed } from './InstagramEmbed'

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
export function MediaPlayer({ media, embed, title, kind, aspect, maxHeight = '82svh', className, onShape }: { media?: string | null; embed?: string | null; title: string; kind?: string | null; aspect?: string | null; maxHeight?: string; className?: string; onShape?: (ratio: number) => void }) {
  const driveLink = isDrive(media) ? media : isDrive(embed) ? embed : null
  const external = toEmbedUrl(embed && !isDrive(embed) ? embed : null)
  const iframeSrc = external ?? (driveLink ? drivePreview(driveLink) : null)
  const fileUrl = !external && media && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(media) ? media : null
  // Drive videos play in the site's own player; if Google refuses the stream, fall back to Drive's player.
  const [streamFailed, setStreamFailed] = useState(false)
  const stream = fileUrl ?? (driveLink && kind !== 'document' && kind !== 'music' && !streamFailed ? driveStream(driveLink) : null)
  const [ratio, setRatio] = useState<number | null>(null)
  const guessed = useMediaRatio(media, embed, aspect)
  const shape = (aspect && aspect !== 'auto' ? null : ratio) ?? guessed
  const poster = driveLink ? imageUrl(driveLink, 1000) : null
  const [loaded, setLoaded] = useState(false)
  useEffect(() => { setStreamFailed(false); setLoaded(false); setRatio(null) }, [media, embed])
  useEffect(() => { onShape?.(shape) }, [shape])
  // Instagram plays in its own player, sized to the post (it has a header and footer around the video)
  if (embed && isInstagram(embed)) return <InstagramEmbed url={embed} title={title} className={className} />
  if (kind === 'music' && external) return <iframe src={external} title={title} className={cn('h-40 w-full rounded-[24px]', className)} allow="autoplay; encrypted-media" loading="lazy" />
  if (kind === 'document' && iframeSrc) return <iframe src={iframeSrc} title={title} className={cn('h-[82svh] w-full rounded-[24px] bg-white', className)} allow="fullscreen" loading="lazy" />
  if (!stream && !iframeSrc) return null
  return (
    <div className={cn('relative grid place-items-center bg-black sm:place-items-start sm:bg-transparent', className)}>
      <div className="relative w-full overflow-hidden bg-black sm:rounded-[24px] sm:shadow-[0_30px_80px_-30px_rgb(0_0_0/0.55)]"
        style={{ aspectRatio: String(shape), width: `min(100%, calc(${maxHeight} * ${shape}))` }}>
        {stream ? (
          <video
            key={stream}
            src={stream}
            poster={poster ?? undefined}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            className="absolute inset-0 h-full w-full bg-black object-contain"
            onPlay={() => logEvent('play', title)}
            onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight); setLoaded(true) }}
            onError={() => { if (driveLink && !fileUrl) setStreamFailed(true) }}
          />
        ) : (
          <>
            {poster && !loaded && <img src={poster} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />}
            {!loaded && <div aria-hidden className="absolute inset-0 grid place-items-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" /></div>}
            <iframe src={iframeSrc!} title={title} className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={() => setLoaded(true)} />
          </>
        )}
      </div>
    </div>
  )
}
