import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useSite } from '@/lib/site'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { IconClose, IconMenu, IconMoon, IconSearch, IconUser, IconSun } from './Icons'
import { DiscoveryButton } from './Discovery'
import { hasVisitorSession } from '@/lib/analytics'

export function Nav() {
  const { bundle } = useSite()
  const { theme, toggle } = useTheme()
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  // Re-checked on every page change (sign-in and sign-out happen on the account page)
  const [signedIn, setSignedIn] = useState(hasVisitorSession)
  useEffect(() => { setSignedIn(hasVisitorSession()) }, [loc.pathname, loc.search])
  useEffect(() => { const f = () => setSignedIn(hasVisitorSession()); addEventListener('se:auth', f); return () => removeEventListener('se:auth', f) }, [])
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' }, [open])
  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0
    setScrolled(y > 24)
    setHidden(y > 400 && y > prev + 4 ? true : y < prev - 4 ? false : hidden)
  })
  const items = bundle.settings.nav.filter((n) => n.enabled)
  const ann = bundle.settings.announcement

  return (
    <>
      <motion.header className="no-print fixed inset-x-0 top-0 z-50" animate={{ y: hidden && !open ? -110 : 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
        {ann.enabled && ann.text && !scrolled && loc.pathname === '/' && (
          <Link to={ann.link || '/'} className="block border-b hairline py-2 text-center text-[13px] muted hover:text-[var(--fg)] transition-colors">{ann.text}</Link>
        )}
        <div className="wrap pt-3">
          <nav aria-label="Main" className={cn('glass lg-refract flex h-14 items-center justify-between gap-4 rounded-full px-2.5 pl-5 transition-all duration-500', scrolled ? 'shadow-[0_10px_40px_-12px_rgb(0_0_0/0.4)]' : '!shadow-none')}>
            <Link to="/" className="whitespace-nowrap text-[15px] font-[650] tracking-[-0.03em]" aria-label="Home">Shloimy<span className="muted hidden font-[450] min-[400px]:inline"> Eisenbach</span></Link>
            <ul className="hidden items-center gap-1 lg:flex">
              {items.map((n) => (
                <li key={n.path}>
                  <NavLink to={n.path} className={({ isActive }) => cn('relative rounded-full px-3 py-1.5 text-[14px] transition-colors', isActive ? 'text-[var(--fg)]' : 'muted hover:text-[var(--fg)]')}>
                    {({ isActive }) => (<>{isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-[var(--surface-2)]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}{n.label}</>)}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-1.5">
              <button className="btn-icon" onClick={() => window.dispatchEvent(new Event('se:command'))} aria-label="Search (Ctrl K)"><IconSearch /></button>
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
          <motion.div className="fixed inset-0 z-40 bg-[var(--bg)] pt-28 lg:hidden" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}>
            <ul className="wrap grid gap-1">
              {[{ label: 'Home', path: '/' }, ...items].map((n, i) => (
                <motion.li key={n.path} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.04, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
                  <NavLink to={n.path} end className={({ isActive }) => cn('block py-1 text-[2.4rem] font-[620] tracking-[-0.045em]', !isActive && 'muted')}>{n.label}</NavLink>
                </motion.li>
              ))}
            </ul>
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
