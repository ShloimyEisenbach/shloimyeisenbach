import { useState, type ReactElement } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Cover } from '@/components/Cover'
import { QrImage } from '@/components/Qr'
import { IconDownload, IconShare, IconWhatsApp, IconQr } from '@/components/Icons'
import { downloadText } from '@/lib/download'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { cn, safeHref } from '@/lib/utils'
import NotFound from './NotFound'
import { logEvent } from '@/lib/analytics'

const vEsc = (s: string) => s.replace(/([\;,])/g, '\\$1').replace(/\n/g, '\\n')
const digits = (s: string) => s.replace(/[^\d+]/g, '')

/** A digital business card to show or share: save contact, call, WhatsApp, email, QR. */
export default function Card() {
  const { bundle } = useSite()
  const s = bundle.settings
  const c = s.card
  const reduce = useReducedMotion()
  const [qr, setQr] = useState(false)
  const [copied, setCopied] = useState(false)
  useMeta(`${s.name} — contact card`, [c.title, c.company].filter(Boolean).join(', ') || s.tagline)
  if (!c.enabled) return <NotFound />
  const [first, ...rest] = s.name.split(' ')
  const vcf = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(rest.join(' '))};${vEsc(first)};;;`, `FN:${vEsc(s.name)}`,
    c.company && `ORG:${vEsc(c.company)}`, c.title && `TITLE:${vEsc(c.title)}`, c.phone && `TEL;TYPE=CELL:${c.phone}`,
    c.email && `EMAIL;TYPE=INTERNET:${c.email}`, c.website && `URL:${c.website}`, c.address && `ADR;TYPE=WORK:;;${vEsc(c.address)};;;;`, 'END:VCARD'].filter(Boolean).join('\r\n')
  const pageUrl = typeof location !== 'undefined' ? location.origin + '/card' : '/card'
  const wa = digits(c.whatsapp || c.phone).replace(/^\+/, '')
  const actions = [
    c.phone && { label: 'Call', href: `tel:${digits(c.phone)}` },
    wa && { label: 'WhatsApp', href: `https://wa.me/${wa}`, icon: <IconWhatsApp width={18} /> },
    c.email && { label: 'Email', href: `mailto:${c.email}` },
    c.website && { label: 'Website', href: c.website },
  ].filter(Boolean) as { label: string; href: string; icon?: ReactElement }[]
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: s.name, url: pageUrl }); return } catch { /* cancelled */ } }
    await navigator.clipboard.writeText(pageUrl); setCopied(true); setTimeout(() => setCopied(false), 1600)
  }
  return (
    <section className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col justify-center px-5 py-12">
      <motion.div initial={reduce ? false : { opacity: 0, y: 24, rotateX: 12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="glass relative overflow-hidden rounded-[32px] p-7 [perspective:1000px]">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full ring-1 ring-[var(--line)]"><Cover src={s.portrait_url} seed={s.name} alt={s.name} /></div>
          <div className="min-w-0">
            <h1 className="chrome-text text-[1.9rem] font-[680] leading-none tracking-[-0.045em]">{s.name}</h1>
            {(c.title || c.company) && <p className="mt-2 muted">{[c.title, c.company].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
        <dl className="mt-7 grid gap-2.5 text-[15px]">
          {c.phone && <div className="flex justify-between gap-4"><dt className="muted">Phone</dt><dd><a href={`tel:${digits(c.phone)}`}>{c.phone}</a></dd></div>}
          {c.email && <div className="flex justify-between gap-4"><dt className="muted">Email</dt><dd className="truncate"><a href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
          {c.website && <div className="flex justify-between gap-4"><dt className="muted">Web</dt><dd className="truncate"><a href={safeHref(c.website)} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, '')}</a></dd></div>}
          {c.address && <div className="flex justify-between gap-4"><dt className="muted">Location</dt><dd className="text-right">{c.address}</dd></div>}
        </dl>
        <button className="btn btn-primary mt-7 w-full !h-12 !text-[16px]" onClick={() => downloadText(vcf, `${s.name.replace(/\s+/g, '-')}.vcf`, 'text/vcard')}><IconDownload width={18} />Save contact</button>
        {actions.length > 0 && <div className={cn('mt-3 grid gap-2', actions.length >= 4 ? 'grid-cols-4' : actions.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {actions.map((a) => <a key={a.label} onClick={() => logEvent('link', a.label)} href={safeHref(a.href)} target={a.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="btn btn-ghost !h-11 !px-2 !text-[14px]">{a.icon}{a.label}</a>)}
        </div>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn btn-ghost !h-11 !text-[14px]" onClick={share}><IconShare width={16} />{copied ? 'Link copied' : 'Share'}</button>
          <button className="btn btn-ghost !h-11 !text-[14px]" onClick={() => setQr((q) => !q)} aria-expanded={qr}><IconQr width={16} />{qr ? 'Hide QR' : 'Show QR'}</button>
        </div>
        {qr && <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="mt-5 grid place-items-center"><div className="rounded-2xl bg-white p-3"><QrImage text={pageUrl} size={200} /></div><p className="mt-2 text-sm muted">Scan to open this card</p></motion.div>}
      </motion.div>
    </section>
  )
}
