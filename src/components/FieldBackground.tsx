import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '@/lib/utils'

/** Silver filaments drifting through a flow field; they part around the pointer. Canvas 2D, ~0.5ms/frame. */
export function FieldBackground({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const reduce = prefersReducedMotion()
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, t = 0
    const pointer = { x: -9999, y: -9999 }
    const N = matchMedia('(max-width: 700px)').matches ? 70 : 160
    type P = { x: number; y: number; px: number; py: number; life: number; speed: number }
    let ps: P[] = []
    const dark = () => document.documentElement.dataset.theme !== 'light'
    const spawn = (): P => { const x = Math.random() * w, y = Math.random() * h; return { x, y, px: x, py: y, life: 200 + Math.random() * 300, speed: 0.4 + Math.random() * 0.9 } }
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1)
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = w * dpr; canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ps = Array.from({ length: N }, spawn)
      ctx.clearRect(0, 0, w, h)
    }
    const angle = (x: number, y: number) => Math.sin(x * 0.0021 + t * 0.00025) * 1.6 + Math.cos(y * 0.0027 - t * 0.0002) * 1.6
    const step = () => {
      t += 16
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,0.045)'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'source-over'
      const d = dark()
      ctx.lineWidth = 0.7
      for (const p of ps) {
        const a = angle(p.x, p.y)
        let vx = Math.cos(a) * p.speed, vy = Math.sin(a) * p.speed
        const dx = p.x - pointer.x, dy = p.y - pointer.y, dist2 = dx * dx + dy * dy
        if (dist2 < 26000) { const f = (1 - dist2 / 26000) * 3.2; const dd = Math.sqrt(dist2) || 1; vx += (dx / dd) * f; vy += (dy / dd) * f }
        p.px = p.x; p.py = p.y; p.x += vx; p.y += vy; p.life--
        const shade = 150 + ((p.x / w) * 105) | 0
        ctx.strokeStyle = d ? `rgba(${shade},${shade + 2},${shade + 6},0.55)` : `rgba(${255 - shade},${255 - shade},${258 - shade},0.35)`
        ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke()
        if (p.life < 0 || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) Object.assign(p, spawn())
      }
    }
    const loop = () => { if (visible && !document.hidden) step(); raf = requestAnimationFrame(loop) }
    resize()
    if (reduce) { for (let i = 0; i < 260; i++) step() } else raf = requestAnimationFrame(loop)
    const onMove = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top }
    const onLeave = () => { pointer.x = pointer.y = -9999 }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(canvas)
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove)
    document.addEventListener('pointerleave', onLeave)
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave) }
  }, [])
  return <canvas ref={ref} aria-hidden className={'pointer-events-none absolute inset-0 h-full w-full ' + className} />
}
