import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Design } from '@/simcha/Design'
import { withBrand } from '@/simcha/brand'
import { loadShare, type Shared } from '@/simcha/share'
import { useSimcha } from '@/simcha/data'
import type { Template } from '@/simcha/types'

/** A shared Simcha Studio design at the width it is given. If it was deleted, the drawn card takes its place. */
export function DesignPicture({ id, fallback }: { id: string; fallback: ReactNode }) {
  const { fonts, ready } = useSimcha(), [s, setS] = useState<Shared | null | undefined>(undefined), box = useRef<HTMLDivElement>(null), [w, setW] = useState(0)
  useEffect(() => { let on = true; setS(undefined); loadShare(id).then((x) => on && setS(x)); return () => { on = false } }, [id])
  useEffect(() => { const el = box.current; if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [s, ready])
  if (s === null) return fallback
  if (!s || !ready) return <div className="aspect-[5/7] w-full animate-pulse rounded-[10px] bg-black/10" />
  const t = withBrand({ id: s.id, slug: s.template_slug, category: '', lang: 'en', published: true, sort: 0, source: 'db', preview: null, title: s.title, width: s.data.width, height: s.data.height, background: s.data.background, layers: s.data.layers } as unknown as Template)
  return <div ref={box} dir="ltr" className="w-full overflow-hidden rounded-[8px]" style={{ height: t.height * (w / t.width) }}>{w > 0 && <Design t={t} fonts={fonts} scale={w / t.width} />}</div>
}
