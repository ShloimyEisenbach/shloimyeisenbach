import { safeHref } from '@/lib/utils'
import { Link } from 'react-router-dom'
import { useSite } from '@/lib/site'
import { RiseIn } from './motion'

export function Footer() {
  const { bundle } = useSite()
  const s = bundle.settings
  return (
    <footer className="no-print mt-40 border-t hairline">
      <div className="wrap grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <RiseIn>
          <Link to="/" className="display chrome-text block text-[clamp(2.4rem,6vw,4.5rem)]">{s.name}</Link>
          <p className="mt-4 max-w-sm muted">{s.tagline}</p>
        </RiseIn>
        <nav aria-label="Footer" className="grid content-start gap-2 text-[15px]">
          {s.nav.filter((n) => n.enabled).map((n) => <Link key={n.path} to={n.path} className="muted hover:text-[var(--fg)] w-fit">{n.label}</Link>)}
        </nav>
        <div className="grid content-start gap-2 text-[15px]">
          {s.socials.map((l) => <a key={l.url} href={safeHref(l.url)} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="muted hover:text-[var(--fg)] w-fit">{l.label}</a>)}
          <Link to="/universe" className="muted hover:text-[var(--fg)] w-fit">Explore my universe</Link>
          <Link to="/new" className="muted hover:text-[var(--fg)] w-fit">What’s new</Link>
          <Link to="/privacy" className="muted hover:text-[var(--fg)] w-fit">Privacy</Link>
        </div>
      </div>
      <div className="wrap flex flex-wrap justify-between gap-4 border-t hairline py-6 text-[13px] muted">
        <span>© {new Date().getFullYear()} {s.name}</span>
        <span>The toolbox is free for everyone. Files you use stay on your device.</span>
      </div>
    </footer>
  )
}
