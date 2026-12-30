import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { hasVisitorSession } from '@/lib/analytics'
import { useDialog } from '@/lib/dialog'
import { useHome, type MenuItem } from '@/lib/home'
import { useSite } from '@/lib/site'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { IconClose, IconMenu, IconMoon, IconSearch, IconSun, IconUser } from './Icons'
import { openSearch, warmSearch } from './SiteSearch'

export function Nav() {
  const { bundle } = useSite()
  const home = useHome()
  const { theme, toggle } = useTheme()
  const loc = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const items = home.nav.filter((n) => n.enabled && n.label && n.path)
  // Re-checked on every page change (sign-in and sign-out happen on the account page)
  const [signedIn, setSignedIn] = useState(hasVisitorSession)
  useEffect(() => { setSignedIn(hasVisitorSession()); setMenu(false) }, [loc.pathname, loc.search])
  useEffect(() => { const f = () => setSignedIn(hasVisitorSession()); addEventListener('se:auth', f); return () => removeEventListener('se:auth', f) }, [])
  useEffect(() => { const f = () => setScrolled(scrollY > 12); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  const account = signedIn ? '/account' : `/account?next=${encodeURIComponent(loc.pathname)}`

  return (
    <>
      <header data-scrolled={scrolled || undefined} className="site-head no-print fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)]">
        <div className="wrap">
          <nav aria-label="Main" className="flex h-[4.7rem] items-center justify-between gap-3">
            <Link id="nav-logo" to="/" className="-my-3 inline-block whitespace-nowrap py-3 text-[1.1875rem] font-[600] tracking-[-0.035em]" aria-label={`${bundle.settings.name}, home`}>Shloimy<span className="max-[359px]:hidden"> Eisenbach</span></Link>
            <ul className="hidden items-center lg:flex">
              {items.map((n) => (
                <li key={n.path}>
                  <NavLink to={n.path} className={({ isActive }) => cn('relative flex h-11 items-center rounded-full px-4 text-[15px] transition-colors', isActive ? 'font-[570] text-[var(--fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]')}>
                    {({ isActive }) => <>{isActive && <motion.span layoutId="nav-pill" aria-hidden className="absolute inset-x-0 inset-y-1 -z-10 rounded-full bg-[var(--surface-2)]" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}{n.label}</>}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="-mr-2.5 flex items-center gap-1 lg:mr-0">
              <button className="nav-btn lg:mr-1 lg:w-auto lg:gap-2.5 lg:bg-[var(--surface-2)] lg:px-4" onClick={() => openSearch()} onPointerEnter={warmSearch} onFocus={warmSearch} aria-label="Search" aria-keyshortcuts="Control+K Meta+K"><IconSearch className="h-[1.35rem] w-[1.35rem] lg:h-[1.1rem] lg:w-[1.1rem]" /><span className="hidden text-[14px] lg:inline">Search</span></button>
              {bundle.settings.accounts_enabled && <Link to={account} className="nav-btn max-lg:hidden" aria-label={signedIn ? 'Your account' : 'Sign in'} title={signedIn ? 'Your account' : 'Sign in'}><IconUser />{signedIn && <span aria-hidden className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--fg)] ring-2 ring-[var(--bg)]" />}</Link>}
              <button className="nav-btn max-lg:hidden" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>
              <button className="nav-btn lg:hidden" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog" aria-label="Menu"><IconMenu width={24} height={24} /></button>
            </div>
          </nav>
        </div>
      </header>

      <AnimatePresence>{menu && <MenuSheet main={items} more={home.footer.filter((n) => n.enabled && n.label && n.path)} account={bundle.settings.accounts_enabled ? { to: account, label: signedIn ? 'Your account' : 'Sign in' } : null} theme={theme} toggle={toggle} onClose={() => setMenu(false)} />}</AnimatePresence>
    </>
  )
}

/** The whole site on one calm page: the main places large, everything else under them. */
function MenuSheet({ main, more, account, theme, toggle, onClose }: { main: MenuItem[]; more: MenuItem[]; account: { to: string; label: string } | null; theme: string; toggle: () => void; onClose: () => void }) {
  const dialog = useDialog<HTMLDivElement>(true, onClose)
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  return (
    <motion.div ref={dialog} role="dialog" aria-modal="true" aria-label="Menu" className="no-print fixed inset-0 z-[90] overflow-y-auto overscroll-contain bg-[var(--bg)] lg:hidden"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
      <div className="wrap flex min-h-full flex-col pb-[max(2rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
        <div className="flex h-[4.7rem] shrink-0 items-center justify-end"><button className="nav-btn -mr-2.5 !text-[var(--fg)]" onClick={onClose} aria-label="Close menu"><IconClose width={24} height={24} /></button></div>
        <nav aria-label="All pages" className="flex flex-1 flex-col pt-4">
          <ul>{main.map((n, i) => (
            <motion.li key={n.path} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.03 + i * 0.035 }}>
              <NavLink to={n.path} onClick={onClose} className="block py-2.5 text-[clamp(2.1rem,10.4vw,3rem)] font-[520] leading-[1.1] tracking-[-0.05em]">{n.label}</NavLink>
            </motion.li>))}</ul>
          <ul className="mt-11 grid grid-cols-2 gap-x-6">{more.map((n) => <li key={n.path}><NavLink to={n.path} onClick={onClose} className={({ isActive }) => cn('flex min-h-12 items-center text-[1.0625rem]', isActive ? 'font-[570]' : 'text-[var(--muted)]')}>{n.label}</NavLink></li>)}</ul>
          <div className="mt-auto flex flex-wrap gap-3 pt-12">
            {account && <Link to={account.to} onClick={onClose} className="btn btn-ghost btn-lg flex-1"><IconUser />{account.label}</Link>}
            <button onClick={toggle} className="btn btn-ghost btn-lg flex-1">{theme === 'dark' ? <IconSun /> : <IconMoon />}{theme === 'dark' ? 'Light' : 'Dark'}</button>
          </div>
        </nav>
      </div>
    </motion.div>
  )
}
