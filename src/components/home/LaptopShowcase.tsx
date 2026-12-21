import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useAppearance, useMotionLevel, webglAvailable } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { imageUrl } from '@/lib/drive'
import { useSite } from '@/lib/site'
import { useNearViewport, useOnScreen } from '../fx'
import type { LaptopApi } from './laptop3d'

/**
 * Scroll story: a closed silver laptop arrives, opens, its display wakes up showing real software,
 * and the camera moves into the screen until it fills the view and hands over to the toolbox.
 */
export function LaptopShowcase() {
  const { bundle } = useSite()
  const a = useAppearance()
  const m = useMotionLevel()
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const { scrollYProgress: p } = useScroll({ target: section, offset: ['start start', 'end end'] })
  const near = useNearViewport(section, '800px')
  const on = useOnScreen(stage, '100px')
  const three = !m.still && webglAvailable()
  const featured = bundle.projects.find((x) => x.featured && (x.cover_url || x.gallery[0]))
  const shotSrc = a.laptop_screen || featured?.cover_url || featured?.gallery[0] || null
  const shot = shotSrc ? imageUrl(shotSrc, 1800) : null
  const tools = enabledTools(bundle)
  const api = useRef<LaptopApi | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!three || !near || !stage.current) return
    let alive = true
    import('./laptop3d').then(({ createLaptop }) => {
      if (!alive || !stage.current) return
      api.current = createLaptop(stage.current, {
        screen: shot,
        dark: () => document.documentElement.dataset.theme !== 'light',
        fallback: (c) => drawToolboxScreen(c, tools.map((t) => ({ glyph: t.glyph, title: t.title })), bundle.settings.name),
      })
      api.current.setProgress(p.get())
      setReady(true)
    }).catch((e) => console.warn('3D laptop unavailable', e))
    return () => { alive = false; api.current?.dispose(); api.current = null }
  }, [three, near, shot])
  useEffect(() => { api.current?.setVisible(on) }, [on, ready])
  useMotionValueEvent(p, 'change', (v) => api.current?.setProgress(v))

  // Tall phone screens have room above the laptop, so the title stays while the lid opens
  const tall = typeof window !== 'undefined' && innerWidth / innerHeight < 0.9
  const textOpacity = useTransform(p, tall ? [0, 0.06, 0.55, 0.66] : [0, 0.06, 0.18, 0.26], [0, 1, 1, 0])
  const textY = useTransform(p, [0, 0.1], [40, 0])
  const fade = useTransform(p, [0.9, 1], [0, 1])
  const caption = useTransform(p, [0.62, 0.72, 0.84, 0.9], [0, 1, 1, 0])

  if (m.still) return <StaticLaptop shot={shot} title={a.laptop_title} caption={a.laptop_caption} />
  return (
    <section ref={section} aria-label={a.laptop_title} className="relative h-[340vh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {three ? (
          <div ref={stage} className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }} />
        ) : (
          <div ref={stage} className="absolute inset-0"><CssLaptop p={p} shot={shot} /></div>
        )}
        <motion.div className="pointer-events-none absolute inset-x-0 top-[max(5.5rem,11vh)] text-center sm:top-[14vh]" style={{ opacity: textOpacity, y: textY }}>
          <h2 className="wrap text-[clamp(2.2rem,5.6vw,5rem)] font-[640] leading-[0.98] tracking-[-0.05em]"><span className="liquid-metal">{a.laptop_title}</span></h2>
          <p className="wrap mt-4 max-w-xl text-lg muted">{a.laptop_caption}</p>
        </motion.div>
        {featured && (
          <motion.p className="pointer-events-none absolute inset-x-0 bottom-[10vh] text-center" style={{ opacity: caption }}>
            <span className="glass inline-flex h-10 items-center rounded-full px-5 text-[14px] font-medium">On screen: {a.laptop_screen ? 'my software' : featured.title}</span>
          </motion.p>
        )}
        {/* The display fills the view and dissolves into the next section */}
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-[var(--bg)]" style={{ opacity: fade }} />
      </div>
    </section>
  )
}

/** Phones and low-powered devices: the same story with CSS 3D transforms (no WebGL). */
function CssLaptop({ p, shot }: { p: ReturnType<typeof useScroll>['scrollYProgress']; shot: string | null }) {
  const lid = useTransform(p, [0.12, 0.5], [-90, 0])
  const enter = useTransform(p, [0, 0.18], [120, 0])
  const screenOn = useTransform(p, [0.46, 0.58], [0, 1])
  const zoom = useTransform(p, [0.58, 0.95], [1, 2.6])
  return (
    <div className="absolute inset-0 grid place-items-center [perspective:1400px]">
      <motion.div className="relative w-[min(86vw,720px)] origin-[50%_40%]" style={{ y: enter, scale: zoom }}>
        <motion.div className="relative mx-auto aspect-[16/10] w-[88%] origin-bottom rounded-t-[18px] bg-gradient-to-b from-[#d7dade] to-[#a9adb4] p-[2.2%] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] [transform-style:preserve-3d]" style={{ rotateX: lid }}>
          <div className="relative h-full w-full overflow-hidden rounded-[8px] bg-black">
            <motion.div className="absolute inset-0" style={{ opacity: screenOn }}>
              {shot ? <img src={shot} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-gradient-to-br from-[#14161b] to-[#05060a] text-white/80"><span className="text-[clamp(1rem,3vw,1.6rem)] font-[620] tracking-[-0.03em]">Shloimy’s Toolbox</span></div>}
            </motion.div>
          </div>
        </motion.div>
        <div className="relative mx-auto h-[14px] w-full rounded-b-[14px] rounded-t-[3px] bg-gradient-to-b from-[#e3e5e8] to-[#8e9299] shadow-[0_20px_40px_-10px_rgb(0_0_0/0.5)]">
          <div className="absolute left-1/2 top-0 h-[5px] w-[16%] -translate-x-1/2 rounded-b-md bg-[#9a9ea5]" />
        </div>
      </motion.div>
    </div>
  )
}

function StaticLaptop({ shot, title, caption }: { shot: string | null; title: string; caption: string }) {
  return (
    <section className="wrap py-24 text-center" aria-label={title}>
      <h2 className="h2 mx-auto max-w-[18ch]">{title}</h2>
      <p className="mx-auto mt-4 max-w-xl muted">{caption}</p>
      {shot && <div className="mx-auto mt-12 w-[min(90vw,760px)] overflow-hidden rounded-[18px] border-[10px] border-[#c9ccd1] bg-black shadow-2xl"><img src={shot} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-[16/10] w-full object-cover" /></div>}
    </section>
  )
}

/** When no screenshot is set: draw the real toolbox (its actual tools) as the laptop's screen. */
function drawToolboxScreen(c: HTMLCanvasElement, tools: { glyph: string; title: string }[], name: string) {
  const g = c.getContext('2d')!, W = c.width, H = c.height
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#111318'); bg.addColorStop(1, '#040507')
  g.fillStyle = bg; g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W * 0.5, H * 0.1, 0, W * 0.5, H * 0.1, W * 0.6); glow.addColorStop(0, 'rgba(143,163,199,0.25)'); glow.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = glow; g.fillRect(0, 0, W, H)
  g.fillStyle = '#f5f5f7'; g.font = '600 64px Inter, system-ui, sans-serif'; g.fillText(`${name.split(' ')[0]}’s Toolbox`, 80, 140)
  g.fillStyle = 'rgba(245,245,247,0.55)'; g.font = '400 30px Inter, system-ui, sans-serif'; g.fillText(`${tools.length} free tools · runs on your device`, 80, 190)
  const cols = 4, cw = (W - 160 - (cols - 1) * 24) / cols, ch = 150
  tools.slice(0, 16).forEach((t, i) => {
    const x = 80 + (i % cols) * (cw + 24), y = 250 + Math.floor(i / cols) * (ch + 24)
    if (y + ch > H - 30) return
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 2
    g.beginPath(); g.roundRect(x, y, cw, ch, 24); g.fill(); g.stroke()
    g.fillStyle = '#e6e8eb'; g.font = '500 44px system-ui, sans-serif'; g.fillText(t.glyph, x + 28, y + 66)
    g.fillStyle = '#f5f5f7'; g.font = '560 28px Inter, system-ui, sans-serif'; g.fillText(t.title.length > 22 ? t.title.slice(0, 21) + '…' : t.title, x + 28, y + 120)
  })
}
