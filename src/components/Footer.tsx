import { Link } from 'react-router-dom'
import { useHome } from '@/lib/home'
import { useSite } from '@/lib/site'
import { safeHref } from '@/lib/utils'
import { getLenis } from './Shell'
import { prefersReducedMotion } from '@/lib/utils'

const link = 'inline-flex min-h-11 items-center text-[15px] text-[var(--muted)] hover:text-[var(--fg)] md:min-h-8'

/** Quiet and complete: every page of the site is one click away from here. */
export function Footer() {
  const { bundle } = useSite()
  const { nav, footer } = useHome()
  const s = bundle.settings
  const on = <T extends { enabled: boolean; label: string }>(l: T[]) => l.filter((n) => n.enabled && n.label)
  const top = () => { const l = getLenis(); if (l) l.scrollTo(0, { duration: 1.1 }); else scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }) }
  return (
    <footer className="no-print relative mt-24 border-t hairline">
      <div className="wrap pb-28 pt-12 lg:pb-10">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="inline-block py-1 text-[19px] font-[650] tracking-[-0.035em]">{s.name}</Link>
            {s.location && <p className="mt-1 text-[15px] muted">{s.location}</p>}
          </div>
          <nav aria-label="Main pages"><h2 className="mb-1 text-[14px] font-[590]">Start here</h2><ul>{on(nav).map((n) => <li key={n.path}><Link to={n.path} className={link}>{n.label}</Link></li>)}</ul></nav>
          <nav aria-label="More pages"><h2 className="mb-1 text-[14px] font-[590]">More to explore</h2><ul>{on(footer).map((n) => <li key={n.path}><Link to={n.path} className={link}>{n.label}</Link></li>)}</ul></nav>
          <div><h2 className="mb-1 text-[14px] font-[590]">Connect</h2><ul>
            {s.socials.map((l) => <li key={l.url}><a href={safeHref(l.url)} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={link}>{l.label}</a></li>)}
            <li><Link to="/privacy" className={link}>Privacy</Link></li>
          </ul></div>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t hairline pt-5 text-[14px] muted">
          <span>© {new Date().getFullYear()} {s.name}. The tools are free for everyone.</span>
          <button onClick={top} className="min-h-11 hover:text-[var(--fg)]">Back to top ↑</button>
        </div>
      </div>
    </footer>
  )
}
