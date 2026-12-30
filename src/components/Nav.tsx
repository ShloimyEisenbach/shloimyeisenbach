import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { hasVisitorSession } from '@/lib/analytics'
import { useDialog } from '@/lib/dialog'
import { useHome, type MenuItem } from '@/lib/home'
import { useSite } from '@/lib/site'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { IconClose, IconFrames, IconInvite, IconMail, IconMenu, IconMoon, IconPage, IconSearch, IconSun, IconTools, IconUser } from './Icons'
import { openSearch, warmSearch } from './SiteSearch'

const ICONS: Record<string, typeof IconTools> = { '/tools': IconTools, '/simcha': IconInvite, '/studio': IconFrames, '/projects': IconFrames, '/contact': IconMail, '/about': IconUser }
/** Full-screen scenes and the invitation editor use the bottom of the phone screen themselves. */
const noDock = (p: string) => p === '/universe' || p === '/light' || p.startsWith('/simcha/')

/** Whether someone is typing: the phone bar steps aside for the keyboard. */
function useTyping() {
  const [on, set] = useState(false)
  useEffect(() => {
    const field = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.matches('textarea, select, input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=button])'))
    const into = (e: FocusEvent) => set(field(e.target)), out = () => set(false)
    addEventListener('focusin', into); addEventListener('focusout', out)
    return () => { removeEventListener('focusin', into); removeEventListener('focusout', out) }
  }, [])
  return on
}

export function Nav() {
  const { bundle } = useSite()
  const home = useHome()
  const { theme, toggle } = useTheme()
  const loc = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const typing = useTyping()
  const items = home.nav.filter((n) => n.enabled && n.label && n.path)
  const dock = !noDock(loc.pathname)
  // Re-checked on every page change (sign-in and sign-out happen on the account page)
  const [signedIn, setSignedIn] = useState(hasVisitorSession)
  useEffect(() => { setSignedIn(hasVisitorSession()); setMenu(false) }, [loc.pathname, loc.search])
  useEffect(() => { const f = () => setSignedIn(hasVisitorSession()); addEventListener('se:auth', f); return () => removeEventListener('se:auth', f) }, [])
  useEffect(() => { const f = () => setScrolled(scrollY > 12); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  const account = signedIn ? '/account' : `/account?next=${encodeURIComponent(loc.pathname)}`

  return (
    <>
      <header className="no-print fixed inset-x-0 top-0 z-50 pt-[max(.6rem,env(safe-area-inset-top))]">
        <div className="wrap">
          <nav aria-label="Main" className={cn('glass flex h-14 items-center justify-between gap-3 rounded-full pl-5 pr-1.5 transition-shadow duration-300', !scrolled && '!shadow-none')}>
            <Link id="nav-logo" to="/" className="-my-3 inline-block whitespace-nowrap py-3 text-[15.5px] font-[650] tracking-[-0.03em]" aria-label={`${bundle.settings.name}, home`}>Shloimy<span className="font-[450] muted max-[359px]:hidden"> Eisenbach</span></Link>
            <ul className="hidden items-center lg:flex">
              {items.map((n) => (
                <li key={n.path}>
                  <NavLink to={n.path} className={({ isActive }) => cn('relative flex h-11 items-center rounded-full px-4 text-[15px] transition-colors', isActive ? 'font-[570] text-[var(--fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]')}>
                    {({ isActive }) => <>{isActive && <motion.span layoutId="nav-pill" aria-hidden className="absolute inset-x-0 inset-y-1 -z-10 rounded-full bg-[var(--surface-2)]" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}{n.label}</>}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="flex items-center">
              <button className={cn('nav-btn lg:mr-1 lg:w-auto lg:gap-2.5 lg:bg-[var(--surface-2)] lg:px-4', dock && 'max-lg:hidden')} onClick={() => openSearch()} onPointerEnter={warmSearch} onFocus={warmSearch} aria-label="Search" aria-keyshortcuts="Control+K Meta+K"><IconSearch /><span className="hidden text-[14px] lg:inline">Search</span></button>
              {bundle.settings.accounts_enabled && <Link to={account} className="nav-btn" aria-label={signedIn ? 'Your account' : 'Sign in'} title={signedIn ? 'Your account' : 'Sign in'}><IconUser />{signedIn && <span aria-hidden className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--fg)] ring-2 ring-[var(--bg)]" />}</Link>}
              <button className="nav-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>
              {!dock && <button className="nav-btn lg:hidden" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog" aria-label="Menu"><IconMenu /></button>}
            </div>
          </nav>
        </div>
      </header>

      {/* Phones and tablets: the main places sit under the thumb */}
      {dock && (
        <nav aria-label="Quick" className={cn('no-print fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(.6rem,env(safe-area-inset-bottom))] transition-[transform,visibility] duration-300 lg:hidden', typing && 'invisible translate-y-full')}>
          <ul className="glass dock mx-auto grid max-w-[440px] auto-cols-fr grid-flow-col rounded-[24px] p-1">
            {items.slice(0, 3).map((n) => { const Icon = ICONS[n.path] ?? IconPage; return <li key={n.path}><NavLink to={n.path} className="dock-item"><Icon width={22} height={22} /><span>{n.short || n.label}</span></NavLink></li> })}
            <li><button className="dock-item" onClick={() => openSearch()} onPointerDown={warmSearch}><IconSearch width={22} height={22} /><span>Search</span></button></li>
            <li><button className="dock-item" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog"><IconMenu width={22} height={22} /><span>Menu</span></button></li>
          </ul>
        </nav>
      )}
      <AnimatePresence>{menu && <MenuSheet main={items} more={home.footer.filter((n) => n.enabled && n.label && n.path)} onClose={() => setMenu(false)} />}</AnimatePresence>
    </>
  )
}

/** The whole site in one sheet that rises from the bottom, within reach of the thumb. */
function MenuSheet({ main, more, onClose }: { main: MenuItem[]; more: MenuItem[]; onClose: () => void }) {
  const dialog = useDialog<HTMLDivElement>(true, onClose)
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  return (
    <motion.div className="no-print fixed inset-0 z-[90] flex items-end lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
      <div aria-hidden className="absolute inset-0 bg-black/50" onClick={onClose} />
      <motion.div ref={dialog} role="dialog" aria-modal="true" aria-label="Menu" className="relative max-h-[88dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg)] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 ring-1 ring-[var(--line)]"
        initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
        <div className="flex justify-end"><button className="-mr-2 grid h-11 w-11 place-items-center rounded-full" onClick={onClose} aria-label="Close menu"><IconClose /></button></div>
        <nav aria-label="All pages">
          <ul>{[{ label: 'Home', path: '/' }, ...main].map((n) => <li key={n.path}><NavLink to={n.path} end={n.path === '/'} onClick={onClose} className={({ isActive }) => cn('block py-1.5 text-[1.9rem] font-[620] leading-tight tracking-[-0.04em]', isActive ? '' : 'text-[var(--muted)]')}>{n.label}</NavLink></li>)}</ul>
          <ul className="mt-6 grid grid-cols-2 gap-x-6 border-t hairline pt-4">{more.map((n) => <li key={n.path}><NavLink to={n.path} onClick={onClose} className={({ isActive }) => cn('flex min-h-11 items-center text-[16px]', isActive ? 'font-[570]' : 'text-[var(--muted)]')}>{n.label}</NavLink></li>)}</ul>
        </nav>
      </motion.div>
    </motion.div>
  )
}
