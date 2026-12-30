import { toolArt } from '@/lib/art'
import { cn } from '@/lib/utils'

/** A tool's sculpted object. Tools without one show their symbol, cut from the same metal. */
export function ToolArt({ slug, glyph, small, className }: { slug: string; glyph?: string; small?: boolean; className?: string }) {
  const src = toolArt(slug, small), size = small ? 192 : 560
  return src
    ? <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" draggable={false} className={cn('block aspect-square object-contain', className)} />
    : <span aria-hidden className={cn('grid aspect-square place-items-center [container-type:inline-size]', className)}><span className="chrome-text text-[58cqw] font-[600] leading-none">{glyph}</span></span>
}
