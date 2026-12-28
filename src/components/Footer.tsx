import { motion, useScroll, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppearance, useMotionLevel } from '@/lib/appearance'
import { useSite } from '@/lib/site'
import { safeHref } from '@/lib/utils'
import { getLenis } from './Shell'
import { Magnetic } from './motion'
import { Starfield } from './Starfield'

/** Curtain reveal: as the last section lifts away, the footer is uncovered beneath it. */
export function Footer() {
  const { bundle } = useSite()
  const s = bundle.settings
  const a = useAppearance()
  const m = useMotionLevel()
  const ref = useRef<HTMLElement>(null)
  // The reveal finishes once the footer's top reaches the upper part of the screen, and never shifts the
  // content further than the space above the headline, so nothing is hidden however tall the footer is
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start end', 'start 35%'] })
  const y = useTransform(p, [0, 1], [-140, 0])
  const scale = useTransform(p, [0, 1], [0.96, 1])
  const lines = a.footer_headline.split('\n').filter(Boolean)
  const email = s.email_public || s.socials.find((l) => l.url.startsWith('mailto:'))?.url.replace('mailto:', '') || ''
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(email); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { location.href = `mailto:${email}` } }
  const top = () => { const l = getLenis(); if (l) l.scrollTo(0, { duration: 1.8 }); else scrollTo({ top: 0, behavior: m.still ? 'auto' : 'smooth' }) }
  return (
    <footer ref={ref} className="no-print relative mt-40 overflow-hidden">
      <div aria-hidden className="relative z-10 h-12 rounded-b-[48px] bg-[var(--bg)] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.5)]" />
      <motion.div className="relative -mt-12 bg-[color-mix(in_srgb,var(--fg)_4%,var(--bg))]" style={m.still ? undefined : { y, scale }}>
        {m.particles > 0 && <Starfield density={m.particles * 0.5} className="opacity-60" />}
        <div className="wrap relative pb-10 pt-[max(170px,18vh)]">
          <h2 className="text-[clamp(3.2rem,13vw,12rem)] font-[680] uppercase leading-[0.86] tracking-[-0.06em]">
            {lines.map((l, i) => <span key={i} className="liquid-metal chrome-sweep loop block" data-text={l} style={{ animationDelay: `${i * 0.6}s` }}>{l}</span>)}
          </h2>
          <div className="mt-14 flex flex-wrap items-center gap-4">
            <Magnetic strength={0.5}><Link to="/contact" className="btn btn-primary !h-16 !px-9 !text-[1.05rem]">Start a project <span aria-hidden>→</span></Link></Magnetic>
            {email && (
              <button onClick={copy} className="group relative flex min-h-16 max-w-full flex-wrap items-baseline gap-x-3 gap-y-1 rounded-full px-2 py-2 text-left text-[clamp(1rem,2vw,1.3rem)] font-[560] tracking-[-0.02em] sm:px-6" aria-label={`Copy email address ${email}`}>
                <span className="link-u break-all">{email}</span>
                <span className="whitespace-nowrap text-sm font-normal muted">{copied ? 'Copied ✓' : 'Click to copy'}</span>
              </button>
            )}
          </div>

          <div className="mt-[14vh] grid gap-10 border-t hairline pt-10 md:grid-cols-[1.2fr_1fr_1fr_auto]">
            <div>
              <Link to="/" className="display chrome-text block text-[clamp(1.8rem,3vw,2.4rem)]">{s.name}</Link>
              <p className="mt-3 max-w-sm text-[15px] muted">{s.tagline}</p>
              <NyClock location={s.location} />
            </div>
            <nav aria-label="Footer" className="grid content-start gap-0 text-[15px] sm:gap-2">
              {s.nav.filter((n) => n.enabled).map((n) => <Link key={n.path} to={n.path} className="link-u muted hover:text-[var(--fg)] w-fit py-2.5 sm:py-0">{n.label}</Link>)}
            </nav>
            <div className="grid content-start gap-0 text-[15px] sm:gap-2">
              {s.socials.map((l) => <a key={l.url} href={safeHref(l.url)} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="link-u muted hover:text-[var(--fg)] w-fit py-2.5 sm:py-0">{l.label}</a>)}
              <Link to="/universe" className="link-u muted hover:text-[var(--fg)] w-fit py-2.5 sm:py-0">Explore my universe</Link>
              <Link to="/new" className="link-u muted hover:text-[var(--fg)] w-fit py-2.5 sm:py-0">What’s new</Link>
              <Link to="/privacy" className="link-u muted hover:text-[var(--fg)] w-fit py-2.5 sm:py-0">Privacy</Link>
            </div>
            <div className="content-start">
              <Magnetic><button onClick={top} className="group grid h-20 w-20 place-items-center rounded-full border hairline transition-colors hover:bg-[var(--fg)] hover:text-[var(--bg)]" aria-label="Back to top">
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="transition-transform duration-500 group-hover:-translate-y-1"><path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button></Magnetic>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap justify-between gap-4 text-[13px] muted">
            <span>© {new Date().getFullYear()} {s.name}</span>
            <span>The toolbox is free for everyone. Files you use stay on your device.</span>
          </div>
        </div>
      </motion.div>
    </footer>
  )
}

/** Live local time in New York. */
function NyClock(_: { location: string }) {
  const fmt = () => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date())
  const [t, setT] = useState(fmt)
  useEffect(() => { const i = setInterval(() => setT(fmt()), 1000); return () => clearInterval(i) }, [])
  return (
    <p className="mt-6 flex items-center gap-2 text-[14px] muted">
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
      New York · <time className="tabular-nums text-[var(--fg)]">{t}</time>
    </p>
  )
}
