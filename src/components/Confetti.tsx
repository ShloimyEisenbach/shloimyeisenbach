import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '@/lib/utils'

/** Lightweight canvas confetti burst. Renders only while `fire` is true. */
export function Confetti({ fire, colors = ['#ffffff', '#c9ccd1', '#d4b06a', '#8e8e93'] }: { fire: boolean; colors?: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!fire || prefersReducedMotion()) return
    const c = ref.current!, ctx = c.getContext('2d')!
    const dpr = Math.min(2, devicePixelRatio)
    c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; ctx.scale(dpr, dpr)
    const W = c.clientWidth, H = c.clientHeight
    const ps = Array.from({ length: 220 }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, col: colors[(Math.random() * colors.length) | 0] }))
    let raf = 0, t = 0
    const loop = () => {
      t++; ctx.clearRect(0, 0, W, H)
      for (const p of ps) { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore() }
      if (t < 260) raf = requestAnimationFrame(loop); else ctx.clearRect(0, 0, W, H)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [fire])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20 h-full w-full" />
}
