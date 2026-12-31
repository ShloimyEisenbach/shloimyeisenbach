import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import deskPoster from '@/assets/mind/poster-desk.webp'
import phonePoster from '@/assets/mind/poster-phone.webp'
import { quick3D, start3D, useAppearance } from '@/lib/appearance'
import { toolArt } from '@/lib/art'
import { enabledTools } from '@/lib/catalog'
import { coverUrl } from '@/lib/drive'
import { pick, useHome, type DestinationKey, type LayoutSection } from '@/lib/home'
import { useContentOf, useSite } from '@/lib/site'
import { cn } from '@/lib/utils'
import { GoTo } from '../Hero'
import { coverOf } from '../home/media'
import { IconArrow } from '../Icons'
import { untilSwept } from '../Shell'
import { phoneFit } from './fit'
import { sharpness } from './Opening'
import type { Hit, Mind } from './scene'

const CARDS = ['sheva-brachos-2', 'bar-mitzvah-2', 'wedding-1', 'kiddush-1', 'baby-boy-1']
const SPARE = ['/home/site.webp', '/art/wheel.webp', '/home/toolbox.webp', '/art/countdown.webp', '/art/timer.webp', '/art/collage.webp']
/** Part of each step the scene stands still at a stop, on both sides of it */
const HOLD = 0.14
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Scroll position to story position: a pause at each stop, movement in between. */
const story = (q: number) => { const i = Math.min(3, Math.floor(q)); return i + clamp((q - i - HOLD) / (1 - 2 * HOLD)) }
const wordsTop = (el: HTMLElement) => [0, 4].map((i) => el.querySelector<HTMLElement>(`.mind-stop-${i} .mind-words`)!.offsetTop)
const isPhone = () => innerWidth < 1024 && innerWidth < innerHeight * 1.15

/**
 * The homepage opening: a mind crowded with sticky notes that gets clearer with every scroll. The words are normal page
 * content that scrolls with the page; the 3D scene stands behind them and follows the scroll position.
 */
export function MindStory({ about, onFail }: { about?: LayoutSection; onFail: () => void }) {
  const home = useHome(), { bundle, ready } = useSite(), { hero } = home, st = bundle.settings, ann = st.announcement
  const statement = about?.subtitle || useAppearance().about_statement || st.intro
  const creative = useContentOf('creative'), navigate = useNavigate()
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), count = useRef<HTMLParagraphElement>(null)
  const [phone, setPhone] = useState(isPhone), [on, setOn] = useState(false)
  const dest = (k: DestinationKey) => home.destinations.find((d) => d.key === k)!
  const all = enabledTools(bundle), rank = pick(home.featured_tools, all, [...all].sort((a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order))
  const tools = [...rank, ...all.filter((t) => !rank.includes(t))].map((t) => t.slug).filter((s) => toolArt(s)).slice(0, 9)
  const covers = pick(home.featured_work, creative, creative).map(coverOf).filter(Boolean).slice(0, 6).map((c) => coverUrl(c!, 640)!)
  const key = JSON.stringify([phone, tools, covers]), start = useRef<() => void>(() => {})

  useEffect(() => { const f = () => setPhone(isPhone()); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])

  // On a phone the still picture stands exactly where the 3D head will be
  useLayoutEffect(() => {
    const place = () => { const el = root.current!, f = phoneFit(el.clientWidth, wordsTop(el)[0]); el.style.setProperty('--unit', `${f.unit}px`); el.style.setProperty('--middle', `${f.middle}px`) }
    place(); addEventListener('resize', place); document.fonts?.ready.then(() => root.current && place())
    return () => removeEventListener('resize', place)
  }, [hero.headline, hero.subtitle, hero.description])

  useEffect(() => {
    const el = root.current!, cv = canvas.current!, stage = cv.parentElement!, stops = [...el.querySelectorAll<HTMLElement>('.mind-stop')], head = document.querySelector<HTMLElement>('.site-head')
    const html = document.documentElement, dark = () => html.dataset.theme !== 'light'
    let mind: Mind | null = null, left: (t: number, s: number) => number = () => 0, dead = false, asked = false, seen = true, going = false, raf = 0, last = 0, clock = 0, q = -1, slow = 0, shown = -1, dpr = sharpness(innerWidth, innerHeight), mx = 0, my = 0, tx = 0, ty = 0
    const where = () => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - stage.clientHeight)) * 4 }

    // The words fade as the scene moves on, and the top menu takes the brightness of the room behind it
    const words = () => {
      const p = where(), s = story(p), r = el.getBoundingClientRect()
      stops.forEach((x, i) => { x.style.opacity = String(clamp(1 - (Math.abs(p - i) - HOLD) / 0.14)) })
      const night = dark() || s < 1.5
      el.dataset.tone = night ? 'dark' : 'light'
      if (head) { const over = r.bottom > 60; head.toggleAttribute('data-over', over); if (over && night && !dark()) head.dataset.theme = 'dark'; else delete head.dataset.theme }
      if (count.current && mind) { const n = left(mind.total, s); if (n !== shown) { shown = n; count.current.innerHTML = `<b>${n}</b> ${n === 1 ? 'thing' : 'things'} on my mind` } }
    }
    const size = () => mind?.size(stage.clientWidth, stage.clientHeight, dpr, wordsTop(el))
    const frame = (now: number) => {
      raf = 0; if (!mind || !seen || document.hidden) { last = 0; return }
      raf = requestAnimationFrame(frame)
      const gap = last ? now - last : 16; last = now
      // Fewer pixels on a device that can't keep up
      slow = gap > 22 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 14 && dpr > 0.75) { dpr *= 0.8; slow = 0; size() }
      const dt = Math.min(0.05, gap / 1000), p = where(); clock += dt
      q = q < 0 ? p : q + (p - q) * (1 - Math.exp(-dt * 9)); mx += (tx - mx) * 0.06; my += (ty - my) * 0.06
      mind.draw(story(q), clock, mx, my)
    }
    const wake = () => { if (!raf && mind && going) raf = requestAnimationFrame(frame) }
    // The scene starts as soon as the first picture is on the screen and the site's content is known
    const go = () => { going = true; load(); for (const e of FIRST) removeEventListener(e, go); if (mind) { size(); setOn(true); wake() } }
    const build = async () => {
      if (asked || dead) return
      asked = true
      const m = await import('./scene')
      if (dead) return
      const made = await m.createMind({ canvas: cv, phone, dark: dark(), tools, cards: CARDS.map((c) => `/simcha/thumb/${c}.webp`), covers, spare: SPARE })
      if (dead) return made.dispose()
      mind = made; left = m.notesLeft; words(); if (going || where() > 0.05) go()
      if (quick3D()) prep = window.setTimeout(() => { import('./pages').then((p) => { if (!dead) p.prepareScenes(covers, SPARE) }).catch(() => {}) }, 2500)
    }
    const load = () => { build().catch(() => { if (!dead) onFail() }) }
    for (const e of FIRST) addEventListener(e, go, { passive: true })
    let prep = 0
    let cancel = () => {}
    const auto = window.setTimeout(() => start.current(), 2500)
    start.current = () => { start.current = () => {}; cancel = start3D(go, Math.max(60, untilSwept())) }

    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() }); io.observe(el)
    const theme = new MutationObserver(() => { mind?.setDark(dark()); words() }); theme.observe(html, { attributes: true, attributeFilter: ['data-theme'] })
    const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; stage.style.cursor = hit(e) ? 'pointer' : '' }
    const hit = (e: MouseEvent) => { const r = cv.getBoundingClientRect(); return mind && going ? mind.pick(e.clientX - r.left, e.clientY - r.top) : null }
    const click = (e: MouseEvent) => { if ((e.target as Element).closest('a, button, .mind-words')) return; const h = hit(e); if (h) navigate(pathOf(h)) }
    const pathOf = (h: Hit) => h.kind === 'tool' ? `/tools/${h.slug}` : h.kind === 'simcha' ? dest('simcha').url : h.kind === 'work' ? dest('work').url : '/contact'
    const resize = () => { size(); words() }
    const lost = (e: Event) => { e.preventDefault(); if (!dead) onFail() }
    addEventListener('scroll', words, { passive: true }); addEventListener('resize', resize); el.addEventListener('pointermove', move, { passive: true }); el.addEventListener('click', click); document.addEventListener('visibilitychange', wake); cv.addEventListener('webglcontextlost', lost)
    words()
    return () => {
      dead = true; cancel(); clearTimeout(prep); clearTimeout(auto); cancelAnimationFrame(raf); io.disconnect(); theme.disconnect(); if (head) { delete head.dataset.theme; head.removeAttribute('data-over') }
      for (const e of FIRST) removeEventListener(e, go)
      removeEventListener('scroll', words); removeEventListener('resize', resize); el.removeEventListener('pointermove', move); el.removeEventListener('click', click); document.removeEventListener('visibilitychange', wake); cv.removeEventListener('webglcontextlost', lost)
      // Cleaning up waits until the next page has settled
      const old = mind; if (old) setTimeout(() => old.dispose(), 1500)
      setOn(false)
    }
  }, [key])
  useEffect(() => { if (ready) start.current() }, [ready, key])

  const name = hero.headline.trim().split(/\s+/), lines = name.length > 1 ? [name[0], name.slice(1).join(' ')] : name
  return (
    <section ref={root} aria-label="Introduction" className="mind" data-tone="dark">
      <div className="mind-stage" data-on={on || undefined}>
        <canvas key={key} ref={canvas} aria-hidden />
        <picture aria-hidden className="mind-poster"><source media="(min-width: 1024px), (min-aspect-ratio: 1.15)" srcSet={deskPoster} /><img src={phonePoster} alt="" decoding="async" /></picture>
        <div aria-hidden className="mind-shade" />
        <p ref={count} aria-hidden className="mind-count" />
      </div>
      <Stop i={0}>
        <h1 aria-label={hero.headline} className="mind-name">{lines.map((l, i) => <span key={i} aria-hidden className="lg:block">{l}{i < lines.length - 1 && ' '}</span>)}</h1>
        <p className="mind-sub">{hero.subtitle}</p>
        <p className="mind-text max-lg:hidden">{hero.description}</p>
        <div className="mind-links">
          {hero.primary.label && <GoTo url={hero.primary.url} className="btn btn-primary btn-lg">{hero.primary.label}</GoTo>}
          {hero.secondary.label && <GoTo url={hero.secondary.url} className="more group max-sm:hidden">{hero.secondary.label}<IconArrow className="transition-transform duration-300 group-hover:translate-x-1" /></GoTo>}
        </div>
        {ann.enabled && ann.text && <p className="mt-9 max-w-[40ch] text-[15px] leading-[1.5] muted max-lg:hidden">{ann.link ? <GoTo url={ann.link} className="inline-block py-1 underline decoration-[var(--faint)] underline-offset-[5px] hover:text-[var(--fg)]">{ann.text}</GoTo> : ann.text}</p>}
      </Stop>
      {(['tools', 'simcha', 'work'] as const).map((k, n) => { const d = dest(k); return (
        <Stop key={k} i={n + 1}>
          <h2 className="mind-title">{d.title}</h2>
          <p className="mind-text">{d.text}</p>
          <div className="mind-links"><GoTo url={d.url} className="btn btn-primary btn-lg">{d.button}</GoTo></div>
        </Stop>) })}
      <Stop i={4}>
        <h2 className="mind-title">{about?.title || 'About me'}</h2>
        <p className="mind-text">{statement}</p>
        <div className="mind-links"><GoTo url="/about" className="btn btn-primary btn-lg">More about me</GoTo><GoTo url="/universe" className="more max-sm:hidden"><span aria-hidden className="planet" />Explore my universe</GoTo></div>
      </Stop>
    </section>
  )
}

const FIRST = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown'] as const
const Stop = ({ i, children }: { i: number; children: React.ReactNode }) => (
  <div className={cn('mind-stop', `mind-stop-${i}`)} style={{ ['--i' as string]: i }}><div className="mind-pin wrap"><div className="mind-words">{children}</div></div></div>
)
