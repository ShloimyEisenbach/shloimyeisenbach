import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { Cover } from '@/components/Cover'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { cn, safeHref } from '@/lib/utils'
import NotFound from './NotFound'
import { logEvent } from '@/lib/analytics'

const isInternal = (u: string) => /^\/(?!\/|\\)/.test(u)

/** Link-in-bio: one page for a TikTok / Instagram / WhatsApp profile. */
export default function Links() {
  const { bundle } = useSite()
  const s = bundle.settings
  const lp = s.links_page
  const reduce = useReducedMotion()
  useMeta(lp.title || s.name, lp.bio)
  if (!lp.enabled) return <NotFound />
  const links = lp.links.filter((l) => l.label && l.url)
  const item = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.12 + i * 0.05, duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } })
  return (
    <section className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col items-center px-5 pb-10 pt-16 text-center">
      <motion.div {...item(0)} className="h-24 w-24 overflow-hidden rounded-full ring-1 ring-[var(--line)] shadow-[0_20px_50px_-20px_rgb(0_0_0/0.5)]">
        <Cover src={s.portrait_url} seed={s.name} alt={s.name} />
      </motion.div>
      <motion.h1 {...item(1)} className="mt-5 text-[1.7rem] font-[650] tracking-[-0.035em]">{lp.title || s.name}</motion.h1>
      {lp.bio && <motion.p {...item(2)} className="mt-2 max-w-xs muted">{lp.bio}</motion.p>}
      <div className="mt-8 grid w-full gap-3">
        {links.map((l, i) => {
          const cls = cn('flex min-h-[3.5rem] w-full items-center justify-center rounded-2xl px-5 text-[16px] font-[560] tracking-[-0.01em] transition-transform active:scale-[.98]', l.highlight ? 'btn-primary' : 'tile')
          return (
            <motion.div key={l.url + i} {...item(i + 3)}>
              {isInternal(l.url) ? <Link to={l.url} onClick={() => logEvent('link', l.label)} className={cls}>{l.label}</Link> : <a href={safeHref(l.url)} onClick={() => logEvent('link', l.label)} target="_blank" rel="noopener noreferrer" className={cls}>{l.label}</a>}
            </motion.div>
          )
        })}
      </div>
      {s.socials.length > 0 && (
        <motion.div {...item(links.length + 3)} className="mt-8 flex flex-wrap justify-center gap-2">
          {s.socials.map((l) => <a key={l.url} onClick={() => logEvent('link', l.label)} href={safeHref(l.url)} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="chip !h-9 !px-4 !text-[14px]">{l.label}</a>)}
        </motion.div>
      )}
      <Link to="/" className="mt-auto pt-12 text-sm muted">shloimyeisenbach.com</Link>
    </section>
  )
}
