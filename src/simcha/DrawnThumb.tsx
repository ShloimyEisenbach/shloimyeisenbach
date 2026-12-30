import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useEdgeTone, withBrand } from './brand'
import { Design } from './Design'
import type { FontDef, Template } from './types'

/** Draws the design itself, scaled to the card, once it scrolls near the screen. */
export default function DrawnThumb({ t, fonts, className }: { t: Template; fonts: FontDef[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [seen, setSeen] = useState(false)
  useEdgeTone(t.preview || t.background)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el)
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '400px' }); io.observe(el)
    return () => { ro.disconnect(); io.disconnect() }
  }, [])
  return (
    <div ref={box} className={cn('relative overflow-hidden bg-[var(--surface-2)]', className)} style={{ aspectRatio: `${t.width} / ${t.height}` }}>
      {seen && w > 0 && (t.preview
        ? <Design t={withBrand({ ...t, background: t.preview, layers: t.layers.filter((l) => l.type === 'text' && l.brand) })} fonts={fonts} scale={w / t.width} className="pointer-events-none" />
        : <Design t={withBrand(t)} fonts={fonts} scale={w / t.width} className="pointer-events-none" />)}
    </div>
  )
}
