import { useState } from 'react'
import { cn } from '@/lib/utils'
import { coverUrl } from '@/lib/drive'

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

/** Shows the cover image, or a unique generated metallic composition derived from the item's slug. */
export function Cover({ src, seed, alt = '', className, label, eager }: { src?: string | null; seed: string; alt?: string; className?: string; label?: string; eager?: boolean }) {
  // If the image can't load (moved, private, blocked), show the generated artwork instead of a broken image
  const [failed, setFailed] = useState<string | null>(null)
  if (src && failed !== src) return <img src={coverUrl(src)!} referrerPolicy="no-referrer" alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(src)} className={cn('h-full w-full object-cover', className)} />
  const h = hash(seed)
  // A close look at the site's sculpture, framed differently for every item
  const x = h % 30 + 35, y = [24, 38, 52, 66, 80][(h >> 8) % 5], zoom = 115 + (h >> 16) % 60
  return (
    <div {...(alt || label ? { role: 'img', 'aria-label': alt || label } : { 'aria-hidden': true })} className={cn('relative h-full w-full overflow-hidden bg-[#101115] [container-type:size]', className)}>
      <div className="cover-s absolute inset-0" style={{ backgroundPosition: `${x}% ${y}%`, backgroundSize: `max(${zoom}%, 100cqh) auto` }} />
      {label && <span className="absolute bottom-4 left-5 text-[14px] font-medium text-white/80">{label}</span>}
    </div>
  )
}
