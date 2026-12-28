import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useSite } from '@/lib/site'
import { useTheme } from '@/lib/theme'
import type { NavItem } from '@/lib/types'
import { cn } from '@/lib/utils'
import { IconClose, IconMenu, IconMoon, IconUser, IconSun } from './Icons'
import { DiscoveryButton } from './Discovery'
import { hasVisitorSession } from '@/lib/analytics'
import { navLogo } from './fx'
import { heroEnd } from './Hero'

const MAIN_DEFAULT = new Set(['/projects', '/studio', '/tools', '/simcha', '/contact'])
const SIMCHA: NavItem = { label: 'Simcha Studio', path: '/simcha', enabled: true, group: 'main' }
/** Always in the Explore menu, even if older saved settings don't list them */
const EXTRA: NavItem[] = [
  { label: 'Write in Light', path: '/light', enabled: true, group: 'explore' },
  { label: 'Universe', path: '/universe', enabled: true, group: 'explore' },
  { label: 'What’s New', path: '/new', enabled: true, group: 'explore' },
]

export function useNavGroups() {
  const { bundle } = useSite()
  const items = bundle.settings.nav.filter((n) => n.enabled)
  const groupOf = (n: NavItem) => n.group ?? (MAIN_DEFAULT.has(n.path) ? 'main' : 'explore')
  const main = items.filter((n) => groupOf(n) === 'main')
  // Contact sits last on the bar, after Explore
  const contact = main.filter((n) => n.path === '/contact')
  const explore = [...items.filter((n) => groupOf(n) === 'explore'), ...EXTRA.filter((e) => !bundle.settings.nav.some((n) => n.path === e.path))]
  // Simcha Studio always sits on the bar, right after the Toolbox, unless saved settings place it elsewhere
  const bar = main.filter((n) => n.path !== '/contact')
  if (!bundle.settings.nav.some((n) => n.path === SIMCHA.path)) { const i = bar.findIndex((n) => n.path === '/tools'); bar.splice(i < 0 ? bar.length : i + 1, 0, SIMCHA) }
  return { main: bar, contact, explore }
}

export function Nav() {
  const { bundle } = useSite()
  const { theme, toggle } = useTheme()
  const { scrollY, scrollYProgress } = useScroll()
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 40, restDelta: 0.001 })
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const [explore, setExplore] = useState(false)
  const loc = useLocation()
  const { main, contact, explore: exploreItems } = useNavGroups()
  // Re-checked on every page change (sign-in and sign-out happen on the account page)
  const [signedIn, setSignedIn] = useState(hasVisitorSession)
  useEffect(() => { setSignedIn(hasVisitorSession()) }, [loc.pathname, loc.search])
  useEffect(() => { const f = () => setSignedIn(hasVisitorSession()); addEventListener('se:auth', f); return () => removeEventListener('se:auth', f) }, [])
  useEffect(() => { setOpen(false); setExplore(false) }, [loc.pathname])
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' }, [open])
  // Sticky bars on pages sit right under the top bar, and move up when it slides away
  useEffect(() => { document.documentElement.style.setProperty('--nav-shown', hidden && !open ? '0px' : '4.6rem') }, [hidden, open])
  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0
    setScrolled(y > 24)
    // Hide while reading downward, come back on the way up. Stay put during the homepage intro.
    const from = Math.max(400, loc.pathname === '/' ? heroEnd + 200 : 0)
    setHidden(y > from && y > prev + 4 ? true : y < prev - 4 ? false : hidden)
  })
  const exploreActive = exploreItems.some((n) => loc.pathname.startsWith(n.path))
  const ann = bundle.settings.announcement
  const dd = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!explore) return
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !dd.current?.contains(e.target as Node)) setExplore(false) }
    addEventListener('pointerdown', close); addEventListener('keydown', close)
    return () => { removeEventListener('pointerdown', close); removeEventListener('keydown', close) }
  }, [explore])

  const link = (n: NavItem) => (
    <li key={n.path}>
      <NavLink to={n.path} className={({ isActive }) => cn('relative rounded-full px-3 py-1.5 text-[14px] transition-colors', isActive ? 'text-[var(--fg)]' : 'muted hover:text-[var(--fg)]')}>
        {({ isActive }) => (<>{isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-[var(--surface-2)]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}{n.label}</>)}
      </NavLink>
    </li>
  )

  return (
    <>
      <motion.header className="no-print fixed inset-x-0 top-0 z-50" initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: hidden && !open ? -110 : 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], opacity: { duration: 0.9, delay: 0.5 } }}>
        <motion.div aria-hidden className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-[var(--faint)] via-[var(--fg)] to-[var(--accent-2)]" style={{ scaleX: progress }} />
        {ann.enabled && ann.text && !scrolled && loc.pathname === '/' && (
          <Link to={ann.link || '/'} className="block border-b hairline py-2 text-center text-[13px] muted hover:text-[var(--fg)] transition-colors">{ann.text}</Link>
        )}
        <div className="wrap pt-3">
          <nav aria-label="Main" className={cn('glass lg-refract flex h-14 items-center justify-between gap-4 rounded-full px-2.5 pl-5 transition-all duration-500', scrolled ? 'shadow-[0_10px_40px_-12px_rgb(0_0_0/0.4)]' : '!shadow-none')}>
            <motion.span style={{ opacity: navLogo }}>
              <Link id="nav-logo" to="/" className="-my-3 inline-block py-3 whitespace-nowrap text-[15px] font-[650] tracking-[-0.03em]" aria-label="Home">Shloimy<span className="muted hidden font-[450] min-[400px]:inline"> Eisenbach</span></Link>
            </motion.span>
            <ul className="hidden items-center gap-1 lg:flex">
              {main.map(link)}
              {exploreItems.length > 0 && (
                <li className="relative">
                  <div ref={dd}>
                    <button onClick={() => setExplore((x) => !x)} aria-expanded={explore} aria-haspopup="true" className={cn('relative flex items-center gap-1 rounded-full px-3 py-1.5 text-[14px] transition-colors', exploreActive || explore ? 'text-[var(--fg)]' : 'muted hover:text-[var(--fg)]')}>
                      {exploreActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-[var(--surface-2)]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                      Explore <motion.svg width="10" height="10" viewBox="0 0 10 10" animate={{ rotate: explore ? 180 : 0 }} aria-hidden><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></motion.svg>
                    </button>
                    <AnimatePresence>
                      {explore && (
                        <motion.ul initial={{ opacity: 0, y: -8, scale: 0.97, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -6, scale: 0.98, filter: 'blur(4px)' }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                          className="glass absolute left-1/2 top-[calc(100%+14px)] grid w-56 -translate-x-1/2 origin-top gap-0.5 rounded-[22px] p-2">
                          {exploreItems.map((n, i) => (
                            <motion.li key={n.path} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                              <NavLink to={n.path} className={({ isActive }) => cn('flex items-center justify-between rounded-[14px] px-3.5 py-2.5 text-[14px] transition-colors hover:bg-[var(--surface-2)]', isActive ? 'bg-[var(--surface-2)] text-[var(--fg)]' : 'muted hover:text-[var(--fg)]')}>
                                {n.label}<span aria-hidden className="opacity-40">→</span>
                              </NavLink>
                            </motion.li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>
                </li>
              )}
              {contact.map(link)}
            </ul>
            <div className="flex items-center gap-1.5">
              <span className="hidden sm:contents"><DiscoveryButton /></span>
              {bundle.settings.accounts_enabled && <span className="hidden sm:contents">{signedIn
                ? <Link to="/account" className="btn-icon" aria-label="Your account"><IconUser /></Link>
                : <Link to={`/account?next=${encodeURIComponent(loc.pathname)}`} className="btn btn-ghost btn-sm !h-10">Sign in</Link>}</span>}
              <button className="btn-icon" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>
              <button className="btn-icon lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <IconClose /> : <IconMenu />}</button>
            </div>
          </nav>
        </div>
      </motion.header>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-40 overflow-y-auto bg-[var(--bg)] pb-10 pt-28 lg:hidden" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}>
            <ul className="wrap grid gap-1">
              {[{ label: 'Home', path: '/', enabled: true }, ...main, ...contact].map((n, i) => (
                <motion.li key={n.path} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.04, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
                  <NavLink to={n.path} end className={({ isActive }) => cn('block py-1 text-[2.4rem] font-[620] tracking-[-0.045em]', !isActive && 'muted')}>{n.label}</NavLink>
                </motion.li>
              ))}
            </ul>
            <motion.div className="wrap mt-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
              <div className="mb-3 text-[12px] uppercase tracking-[0.2em] muted">Explore</div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
                {exploreItems.map((n) => <li key={n.path}><NavLink to={n.path} className={({ isActive }) => cn('block py-1.5 text-xl font-[560] tracking-[-0.02em]', !isActive && 'muted')}>{n.label}</NavLink></li>)}
              </ul>
            </motion.div>
            <motion.div className="wrap mt-8 flex flex-wrap gap-3 sm:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
              <span onClickCapture={() => setOpen(false)}><DiscoveryButton variant="button" /></span>
              {bundle.settings.accounts_enabled && <Link to={signedIn ? '/account' : `/account?next=${encodeURIComponent(loc.pathname)}`} className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}><IconUser width={16} />{signedIn ? 'Your account' : 'Sign in'}</Link>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
