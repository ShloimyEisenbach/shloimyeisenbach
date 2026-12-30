import { Link } from 'react-router-dom'
import { useHome } from '@/lib/home'
import { useSite } from '@/lib/site'
import { safeHref } from '@/lib/utils'
import { getLenis } from './Shell'
import { prefersReducedMotion } from '@/lib/utils'

const link = 'inline-flex min-h-12 items-center text-[1.0625rem] text-[var(--muted)] hover:text-[var(--fg)] md:min-h-10'

/** Quiet and complete: every page of the site is one click away from here. */
export function Footer() {
  const { bundle } = useSite()
  const { nav, footer } = useHome()
  const s = bundle.settings
  const on = <T extends { enabled: boolean; label: string }>(l: T[]) => l.filter((n) => n.enabled && n.label)
  const top = () => { const l = getLenis(); if (l) l.scrollTo(0, { duration: 1.1 }); else scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }) }
  return (
    <footer className="no-print relative mt-28 border-t md:mt-40 hairline">
      <div className="wrap pb-12 pt-20 md:pt-28">
        <div className="grid grid-cols-2 gap-x-6 gap-y-14 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="inline-block py-1 text-[1.75rem] font-[540] tracking-[-0.045em]">{s.name}</Link>
            {s.location && <p className="mt-1.5 text-[1.0625rem] muted">{s.location}</p>}
          </div>
          <nav aria-label="Main pages"><h2 className="mb-3 text-[1.0625rem] font-[570]">Start here</h2><ul>{on(nav).map((n) => <li key={n.path}><Link to={n.path} className={link}>{n.label}</Link></li>)}</ul></nav>
          <nav aria-label="More pages"><h2 className="mb-3 text-[1.0625rem] font-[570]">More to explore</h2><ul>{on(footer).map((n) => <li key={n.path}><Link to={n.path} className={link}>{n.label}</Link></li>)}</ul></nav>
          <div><h2 className="mb-3 text-[1.0625rem] font-[570]">Connect</h2><ul>
            {s.socials.map((l) => <li key={l.url}><a href={safeHref(l.url)} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={link}>{l.label}</a></li>)}
            <li><Link to="/privacy" className={link}>Privacy</Link></li>
          </ul></div>
        </div>
        <div className="mt-16 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t hairline pt-7 text-[15px] leading-relaxed muted md:mt-24">
          <span>© {new Date().getFullYear()} {s.name}. The tools are free for everyone.</span>
          <button onClick={top} className="min-h-11 hover:text-[var(--fg)]">Back to top ↑</button>
        </div>
      </div>
    </footer>
  )
}
