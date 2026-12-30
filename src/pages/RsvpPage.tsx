import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'
import { DesignPicture } from '@/rsvp/DesignPicture'
import { CARD_H, CARD_W, InviteCard, STRINGS, calendarFile, loadEvent, mapLink, pastDeadline, type RsvpEvent, type Status } from '@/rsvp/invite'
import { PageView } from '@/tools/print/sheet'
import { artUrl, ownOf, themeOf } from '@/tools/print/art'
import { downloadBlob } from '@/lib/download'
import { useMeta } from '@/lib/meta'
import { prefersReducedMotion } from '@/lib/utils'
import NotFound from './NotFound'
import '@/rsvp/rsvp.css'

interface Mine { key: string; sent?: { name: string; status: Status; men: number; women: number; children: number; phone: string; note: string } }
const slot = (id: string) => `se:rsvp:${id}`
/** The guest's own reply stays on their device, so they can change it later. */
const readMine = (id: string): Mine => { try { const m = JSON.parse(localStorage.getItem(slot(id)) || 'null') as Mine | null; if (m?.key) return m } catch { /* */ } return { key: crypto.randomUUID() } }
const keepMine = (id: string, m: Mine) => { try { localStorage.setItem(slot(id), JSON.stringify(m)) } catch { /* */ } }

export default function RsvpPage() {
  const { id = '' } = useParams()
  const [e, setE] = useState<RsvpEvent | null | 'offline' | undefined>(undefined)
  const [open, setOpen] = useState(prefersReducedMotion)
  const load = () => { setE(undefined); loadEvent(id).then(setE) }
  useEffect(load, [id])
  const ok = e && e !== 'offline' ? e : null
  useMeta(ok ? ok.title : 'You’re invited', 'Tap to see the invitation and reply.')
  useEffect(() => { const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m); return () => m.remove() }, [])
  if (e === null) return <NotFound />
  if (e === 'offline') return <div className="wrap grid min-h-[80vh] place-content-center justify-items-center gap-6 text-center"><h1 className="h3">The invitation couldn’t load</h1><button className="btn btn-primary" onClick={load}>Try again</button></div>
  if (!ok) return <div className="grid min-h-screen place-items-center"><span role="status" aria-label="Opening the invitation" className="h-7 w-7 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" /></div>
  const i = ok.details, th = themeOf(i.theme), s = STRINGS[i.lang], rtl = i.lang !== 'en'
  return (
    <div className="rsvp" dir={rtl ? 'rtl' : 'ltr'} lang={i.lang} data-clarity-mask="true" style={{ '--r-base': th.base, '--r-ink': th.ink, '--r-gold': th.gold, '--r-paper': th.paper, '--r-text': th.text, '--r-tint': th.tint, '--r-font': rtl ? th.he : th.en } as CSSProperties}>
      <div className="rsvp-bg" aria-hidden style={{ backgroundImage: `url("${artUrl(i.theme, 900, 1200, 1, 'invitation')}")` }} />
      <div className="rsvp-wrap">
        <motion.div className="rsvp-card" initial={false} animate={open ? { opacity: 1, y: 0, rotateX: 0 } : { opacity: 0, y: 60, rotateX: 14 }} transition={{ duration: .9, ease: [.2, .8, .2, 1], delay: open ? .15 : 0 }}>
          {i.design ? <DesignPicture id={i.design} fallback={<PageView w={CARD_W} h={CARD_H}><InviteCard i={i} /></PageView>} /> : <PageView w={CARD_W} h={CARD_H}><InviteCard i={i} /></PageView>}
        </motion.div>
        <motion.div className="rsvp-side" initial={false} animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }} transition={{ duration: .8, ease: [.2, .8, .2, 1], delay: open ? .45 : 0 }}><ReplyForm e={ok} /></motion.div>
      </div>
      <p className="rsvp-made"><Link to="/tools/rsvp">Make your own page, free</Link></p>
      <AnimatePresence>{!open && <Envelope key="env" letter={(i.en || i.he).trim()[0] ?? '♥'} title={ok.title} say={s.open} theme={i.theme} onOpen={() => setOpen(true)} />}</AnimatePresence>
    </div>
  )
}

/** A sealed envelope. One tap breaks the seal, the flap lifts, and the card comes out. */
function Envelope({ letter, title, say, theme, onOpen }: { letter: string; title: string; say: string; theme: Parameters<typeof artUrl>[0]; onOpen: () => void }) {
  const [go, setGo] = useState(false), paper = ownOf(theme)?.files.envelope
  useEffect(() => { if (!go) return; const t = setTimeout(onOpen, 1250); return () => clearTimeout(t) }, [go])
  useEffect(() => { const o = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = o } }, [])
  return (
    <motion.div className="rsvp-env" data-go={go} data-paper={!!paper} style={paper ? ({ '--env-paper': `url("${paper}")` } as CSSProperties) : undefined} exit={{ opacity: 0 }} transition={{ duration: .7 }}>
      <motion.button type="button" className="rsvp-env-btn" onClick={() => setGo(true)} aria-label={`${title}. ${say}`} initial={{ y: 60, opacity: 0, rotateX: 18 }} animate={{ y: 0, opacity: 1, rotateX: 0 }} exit={{ y: 160, opacity: 0 }} transition={{ duration: .9, ease: [.2, .8, .2, 1] }}>
        <span className="env-back" />
        <span className="env-card" style={{ backgroundImage: `url("${artUrl(theme, CARD_W, CARD_H, 1, 'invitation')}")` }} />
        <span className="env-front"><span className="env-l" /><span className="env-r" /><span className="env-b" /></span>
        <span className="env-flap"><span className="env-flap-out" /><span className="env-flap-in" style={{ backgroundImage: `url("${artUrl(theme, 700, 500, 1, 'invitation')}")` }} /></span>
        <span className="env-seal"><span dir="auto">{letter}</span></span>
      </motion.button>
      <p className="env-say">{say}</p>
    </motion.div>
  )
}

function Stepper({ label, value, onChange, less, more }: { label: string; value: number; onChange: (n: number) => void; less: string; more: string }) {
  return (
    <div className="r-step" role="group" aria-label={label}>
      <span>{label}</span>
      <div dir="ltr"><button type="button" aria-label={less} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button><output aria-live="polite">{value}</output><button type="button" aria-label={more} disabled={value >= 50} onClick={() => onChange(value + 1)}>+</button></div>
    </div>
  )
}

function ReplyForm({ e }: { e: RsvpEvent }) {
  const i = e.details, s = STRINGS[i.lang]
  const [mine, setMine] = useState(() => readMine(e.id)), had = mine.sent
  const [edit, setEdit] = useState(!had)
  const blank = { name: '', status: '' as Status | '', men: i.split ? 0 : 1, women: 0, children: 0, phone: '', note: '' }
  const [f, setF] = useState<Omit<typeof blank, 'status'> & { status: Status | '' }>(had ? { ...had } : blank)
  const put = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [bot, setBot] = useState({ required: false, token: '' })
  const check = useRef<BotCheckHandle>(null), began = useRef(Date.now()), trap = useRef<HTMLInputElement>(null), done = useRef<HTMLDivElement>(null)
  const over = e.closed || pastDeadline(i.until)
  const until = useMemo(() => i.until && new Date(`${i.until}T12:00`).toLocaleDateString(i.lang === 'en' ? 'en-US' : 'he-IL', { weekday: 'long', month: 'long', day: 'numeric' }), [i.until, i.lang])

  const send = async (ev: FormEvent) => {
    ev.preventDefault(); if (busy || !f.status) return
    if (pastDeadline(i.until)) return setError(s.closed) // the day can end while the form is open
    setBusy(true); setError('')
    try {
      keepMine(e.id, mine) // the key is safe before sending, so a lost answer can still be changed and never counts twice
      const r = await fetch('/api/rsvp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: e.id, key: mine.key, ...f, token: bot.token, website: trap.current?.value ?? '', elapsed: Date.now() - began.current }) })
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!r.ok || !j.ok) throw new Error(j.error || 'Your reply didn’t go through. Try again.')
      const m = { key: mine.key, sent: { ...f, status: f.status } }
      keepMine(e.id, m); setMine(m); setEdit(false); requestAnimationFrame(() => done.current?.focus())
    } catch (x) { setError(x instanceof TypeError ? 'No connection. Check your internet and try again.' : (x as Error).message) }
    finally { setBusy(false); check.current?.reset() }
  }
  const extras = (
    <div className="r-row">
      {i.date && <button type="button" className="r-soft" onClick={() => downloadBlob(new Blob([calendarFile(i, e.title, `${location.origin}/rsvp/${e.id}`)], { type: 'text/calendar;charset=utf-8' }), 'simcha.ics')}>{s.cal}</button>}
      {(i.place || i.address) && <a className="r-soft" href={mapLink(i)} target="_blank" rel="noopener noreferrer">{s.map}</a>}
    </div>
  )
  if (!edit && mine.sent) return (
    <div className="r-panel r-done" ref={done} tabIndex={-1} role="status">
      <span className="r-mark" aria-hidden>{mine.sent.status === 'yes' ? <svg viewBox="0 0 52 52"><path d="M14 27l8.5 8.5L39 18" /></svg> : <svg viewBox="0 0 52 52"><path d="M26 38s-12-7.4-12-15.6A6.4 6.4 0 0 1 26 19a6.4 6.4 0 0 1 12 3.4C38 30.6 26 38 26 38z" /></svg>}</span>
      <h1>{mine.sent.status === 'yes' ? s.tyes : mine.sent.status === 'no' ? s.tno : s.tmaybe}</h1>
      <p dir="auto">{mine.sent.name}{mine.sent.status !== 'no' && mine.sent.men + mine.sent.women + mine.sent.children > 0 && ` · ${mine.sent.men + mine.sent.women + mine.sent.children}`}</p>
      {extras}
      {!over && <div className="r-links"><button type="button" onClick={() => { began.current = Date.now() - 5000; setEdit(true) }}>{s.change}</button><button type="button" onClick={() => { const m = { key: crypto.randomUUID() }; keepMine(e.id, m); setMine(m); setF(blank); setEdit(true) }}>{s.other}</button></div>}
    </div>
  )
  if (over) return <div className="r-panel r-done"><h1>{s.closed}</h1>{extras}</div>
  const going = f.status === 'yes' || f.status === 'maybe'
  return (
    <form className="r-panel" onSubmit={send}>
      <h1>{s.q}</h1>
      {until && <p className="r-until">{s.until} {until}</p>}
      <div className="r-pick" role="radiogroup" aria-label={s.q}>
        {(['yes', 'maybe', 'no'] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={f.status === k} data-k={k} onClick={() => put({ status: k })}>{s[k]}</button>)}
      </div>
      <div className="r-more" data-open={!!f.status} inert={!f.status}>
        <div>
          {going && (i.split
            ? <fieldset><legend>{s.many}</legend>{(['men', 'women', 'children'] as const).map((k) => <Stepper key={k} label={s[k]} value={f[k]} onChange={(n) => put({ [k]: n })} less={s.less} more={s.more} />)}</fieldset>
            : <Stepper label={s.many} value={f.men} onChange={(n) => put({ men: n })} less={s.less} more={s.more} />)}
          <label>{s.name}<input dir="auto" value={f.name} maxLength={80} autoComplete="name" required onChange={(x) => put({ name: x.target.value })} /></label>
          {i.phone && <label>{s.phone}<input dir="ltr" type="tel" value={f.phone} maxLength={40} autoComplete="tel" onChange={(x) => put({ phone: x.target.value })} /></label>}
          <label>{s.note}<textarea dir="auto" rows={2} value={f.note} maxLength={500} onChange={(x) => put({ note: x.target.value })} /></label>
          <input ref={trap} name="website" tabIndex={-1} autoComplete="off" aria-hidden className="r-trap" />
          <BotCheck ref={check} action="rsvp" onState={(required, token) => setBot({ required, token })} />
          {error && <p role="alert" className="r-error">{error}</p>}
          <button className="r-send" disabled={busy || !f.name.trim() || (f.status === 'yes' && !(f.men + f.women + f.children)) || (bot.required && !bot.token)}>{busy ? s.sending : s.send}</button>
          <p className="r-only">{s.only}</p>
        </div>
      </div>
    </form>
  )
}
