import { useEffect, useRef, type MutableRefObject } from 'react'
import { useOnScreen } from './fx'

/**
 * Silver particles in depth. They drift toward the viewer, lean away from the pointer,
 * and stretch into streaks as `speed` rises (the hero raises it while you scroll).
 * Canvas 2D: no WebGL needed, paused when off screen or in a background tab.
 */
export function Starfield({ density = 1, speed, className = '', still = false }: { density?: number; speed?: MutableRefObject<number>; className?: string; still?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const on = useOnScreen(ref)
  useEffect(() => {
    if (!on || density <= 0) return
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let w = 0, h = 0, dpr = 1, raf = 0
    const N = Math.round((innerWidth < 700 ? 220 : 520) * Math.min(2, density))
    const stars = Array.from({ length: N }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), pz: 0 }))
    stars.forEach((s) => (s.pz = s.z))
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1)
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = w * dpr; canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2
    }
    const draw = () => {
      const dark = document.documentElement.dataset.theme !== 'light'
      const v = still ? 0 : 0.0009 + (speed?.current ?? 0) * 0.02
      pointer.x += (pointer.tx - pointer.x) * 0.04; pointer.y += (pointer.ty - pointer.y) * 0.04
      ctx.clearRect(0, 0, w, h)
      const f = Math.max(w, h) * 0.5, cx = w / 2 - pointer.x * 30, cy = h / 2 - pointer.y * 20
      const streak = v > 0.004
      ctx.lineCap = 'round'
      for (const s of stars) {
        s.pz = s.z
        s.z -= v
        if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; s.pz = 1; continue }
        // lean away from the pointer, more for near particles
        const px = s.x - pointer.x * 0.05 * (1 - s.z), py = s.y - pointer.y * 0.05 * (1 - s.z)
        const sx = cx + (px / s.z) * f, sy = cy + (py / s.z) * f
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) { if (v > 0) { s.z = 1; s.pz = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1 } continue }
        const near = 1 - s.z
        const a = Math.min(1, near * 1.4) * (dark ? 0.9 : 0.55)
        const size = 0.4 + near * 1.8
        const c = dark ? `rgba(226,230,238,${a})` : `rgba(40,44,52,${a})`
        if (streak) {
          const ox = cx + (px / s.pz) * f, oy = cy + (py / s.pz) * f
          ctx.strokeStyle = c; ctx.lineWidth = size
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(sx, sy); ctx.stroke()
        } else {
          ctx.fillStyle = c
          ctx.beginPath(); ctx.arc(sx, sy, size * 0.6, 0, Math.PI * 2); ctx.fill()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(draw) }
    resize()
    addEventListener('resize', resize)
    addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', vis)
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', vis) }
  }, [on, density, speed, still])
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />
}
