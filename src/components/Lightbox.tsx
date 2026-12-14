import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { IconClose } from './Icons'
import { toEmbedUrl } from '@/lib/sanitize'
import { imageUrl, isDrive } from '@/lib/drive'
import { MediaPlayer } from './MediaPlayer'

export interface LightboxItem { src?: string | null; embed?: string | null; title: string; caption?: string; type?: string; aspect?: string | null }

export function Lightbox({ items, index, onIndex }: { items: LightboxItem[]; index: number | null; onIndex: (i: number | null) => void }) {
  useEffect(() => {
    if (index === null) return
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onIndex(null)
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length)
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length)
    }
    window.addEventListener('keydown', on)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', on); document.body.style.overflow = '' }
  }, [index, items.length, onIndex])
  const it = index !== null ? items[index] : null
  const driveImg = it?.src && isDrive(it.src) && (!it.type || ['photo', 'ai-art', 'design', 'image'].includes(it.type))
  const embed = it ? toEmbedUrl(it.embed) ?? (it.src && isDrive(it.src) && !driveImg ? 'drive' : null) : null
  const isVideo = it?.src && /\.(mp4|webm|mov)(\?|$)/i.test(it.src)
  const isAudio = it?.src && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(it.src)
  const isDoc = it?.src && /\.pdf(\?|$)/i.test(it.src)
  return (
    <AnimatePresence>
      {it && (
        <motion.div role="dialog" aria-modal aria-label={it.title} className="fixed inset-0 z-[120] flex flex-col bg-black/95 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-lenis-prevent>
          <div className="flex items-center justify-between p-4 md:p-6">
            <div><div className="font-medium">{it.title}</div>{it.caption && <div className="text-sm text-white/60">{it.caption}</div>}</div>
            <div className="flex items-center gap-3">
              {items.length > 1 && <span className="text-sm text-white/60">{index! + 1} / {items.length}</span>}
              <button className="grid h-10 w-10 place-items-center rounded-full bg-white/10" onClick={() => onIndex(null)} aria-label="Close"><IconClose /></button>
            </div>
          </div>
          <div className="relative flex flex-1 items-center justify-center px-4 pb-6" onClick={(e) => e.target === e.currentTarget && onIndex(null)}>
            <motion.div key={index} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }} className="flex max-h-full w-full max-w-6xl items-center justify-center">
              {embed ? <MediaPlayer media={it.src} embed={it.embed} title={it.title} kind={it.type} aspect={it.aspect} maxHeight="78svh" className="w-full !bg-transparent" />
                : isVideo ? <video src={it.src!} controls autoPlay className="max-h-[80vh] rounded-2xl" />
                : isAudio ? <audio src={it.src!} controls autoPlay className="w-full max-w-lg" />
                : isDoc ? <iframe src={it.src!} title={it.title} className="h-[80vh] w-full rounded-2xl bg-white" />
                : it.src ? <img src={imageUrl(it.src, 2400)!} referrerPolicy="no-referrer" alt={it.title} className="max-h-[80vh] max-w-full rounded-xl object-contain" />
                : <p className="text-white/60">No preview available.</p>}
            </motion.div>
            {items.length > 1 && <>
              <button aria-label="Previous" onClick={() => onIndex((index! - 1 + items.length) % items.length)} className="absolute left-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-xl">‹</button>
              <button aria-label="Next" onClick={() => onIndex((index! + 1) % items.length)} className="absolute right-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-xl">›</button>
            </>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
