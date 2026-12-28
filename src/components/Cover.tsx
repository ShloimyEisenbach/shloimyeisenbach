import { useState } from 'react'
import { cn } from '@/lib/utils'
import { imageUrl } from '@/lib/drive'

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

/** Shows the cover image, or a unique generated metallic composition derived from the item's slug. */
export function Cover({ src, seed, alt = '', className, label }: { src?: string | null; seed: string; alt?: string; className?: string; label?: string }) {
  // If the image can't load (moved, private, blocked), show the generated artwork instead of a broken image
  const [failed, setFailed] = useState<string | null>(null)
  if (src && failed !== src) return <img src={imageUrl(src, 1600)!} referrerPolicy="no-referrer" alt={alt} loading="lazy" decoding="async" onError={() => setFailed(src)} className={cn('h-full w-full object-cover', className)} />
  const h = hash(seed)
  const a = h % 360, b = (h >> 8) % 100, c = (h >> 16) % 100
  const shape = h % 3
  return (
    <div {...(alt || label ? { role: 'img', 'aria-label': alt || label } : { 'aria-hidden': true })} className={cn('relative h-full w-full overflow-hidden', className)}
      style={{ background: `conic-gradient(from ${a}deg at ${20 + b * 0.6}% ${30 + c * 0.4}%, #0d0e10, #6b7079, #e9ebee, #3d4046, #0d0e10)` }}>
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at ${100 - b}% ${c}%, rgb(255 255 255 / .35), transparent 40%)`, mixBlendMode: 'overlay' }} />
      {shape === 0 && <div className="absolute rounded-full border border-white/30" style={{ width: '70%', aspectRatio: '1', left: `${b / 3}%`, top: `${c / 4}%` }} />}
      {shape === 1 && <div className="absolute inset-x-0 h-px bg-white/40" style={{ top: `${30 + (c % 40)}%` }} />}
      {shape === 2 && <div className="absolute border-l border-white/30 h-full" style={{ left: `${25 + (b % 50)}%` }} />}
      {label && <span className="absolute bottom-4 left-5 text-[13px] font-medium text-white/80">{label}</span>}
    </div>
  )
}
