import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { IconArrow, IconClose, IconDownload, IconPlus, IconQr, IconTrash, IconWhatsApp } from '@/components/Icons'
import { useQrDataUrl } from '@/components/Qr'
import { useVisitor, visitorClient } from '@/lib/account'
import { logEvent } from '@/lib/analytics'
import { confirmDialog } from '@/lib/confirm'
import { dataUrlToBlob, downloadBlob } from '@/lib/download'
import { whatsappUrl } from '@/lib/share'
import { useSite } from '@/lib/site'
import { tab } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { DesignPicture } from '@/rsvp/DesignPicture'
import { CARD_H, CARD_W, INVITE, InviteCard, OCCASIONS, OCCASION_DESIGN, csvOf, isUuid, readInvite, titleOf, totalsOf, type Invite, type Reply, type RsvpEvent, type Status } from '@/rsvp/invite'
import { Group, L, ResetButton, Seg, ToolLayout, makeShortLink, useToolState } from '../kit'
import { PageView, ThemePicker } from '../print/sheet'
import { artUrl, themeFor } from '../print/art'

const friendly = (m: string) => (/does not exist|schema cache|PGRST20/i.test(m) ? 'Guest replies aren’t switched on yet. Try again soon.' : /too many|limit/i.test(m) ? m : /JWT|expired/i.test(m) ? 'Your sign-in ended. Sign in again.' : 'That didn’t work. Check your connection and try again.')
async function db() { const c = await visitorClient(); if (!c) throw new Error('This isn’t available right now.'); return c }
const REPLY = 'id, name, status, men, women, children, phone, note, by_host, created_at'

const api = {
  async list() { const { data, error } = await (await db()).from('rsvp_events').select('id, title, details, closed').order('created_at', { ascending: false }).limit(100); if (error) throw new Error(friendly(error.message)); return (data as RsvpEvent[]).map((e) => ({ ...e, details: readInvite(e.details) })) },
  async create(i: Invite) { const { data, error } = await (await db()).from('rsvp_events').insert({ title: titleOf(i), details: i }).select('id').single(); if (error) throw new Error(friendly(error.message)); return (data as { id: string }).id },
  async update(id: string, p: { title?: string; details?: Invite & { link?: string }; closed?: boolean }) { const { error } = await (await db()).from('rsvp_events').update(p).eq('id', id); if (error) throw new Error(friendly(error.message)) },
  async remove(id: string) { const { error } = await (await db()).from('rsvp_events').delete().eq('id', id); if (error) throw new Error(friendly(error.message)) },
  async replies(event: string) {
    const c = await db(), all: Reply[] = []
    for (let from = 0; ; from += 1000) { // the database hands out at most 1,000 at a time
      const { data, error } = await c.from('rsvp_replies').select(REPLY).eq('event_id', event).order('created_at', { ascending: false }).order('id').range(from, from + 999)
      if (error) throw new Error(friendly(error.message))
      all.push(...(data as Reply[])); if (data.length < 1000) return all
    }
  },
  async add(event: string, r: Pick<Reply, 'name' | 'status' | 'men' | 'women' | 'children'>) { const { error } = await (await db()).from('rsvp_replies').insert({ event_id: event, ...r }); if (error) throw new Error(friendly(error.message)) },
  async drop(id: string) { const { error } = await (await db()).from('rsvp_replies').delete().eq('id', id); if (error) throw new Error(friendly(error.message)) },
}

const Card = ({ i }: { i: Invite }) => i.design ? <DesignPicture id={i.design} fallback={<PageView w={CARD_W} h={CARD_H}><InviteCard i={i} /></PageView>} /> : <PageView w={CARD_W} h={CARD_H}><InviteCard i={i} /></PageView>
/** The picture WhatsApp shows with the link. */
const Preview = ({ i }: { i: Invite }) => (
  <div style={{ position: 'relative', width: 1200, height: 630, overflow: 'hidden', background: themeFor(i.theme, 'invitation').base }}>
    <img src={artUrl(themeFor(i.theme, 'invitation').id, 'invitation', true)} alt="" style={{ position: 'absolute', left: -60, top: -60, width: 1320, height: 750, maxWidth: 'none', objectFit: 'cover', filter: 'blur(24px)' }} />
    <div style={{ position: 'absolute', left: i.design ? 400 : 396, top: 30, width: i.design ? 400 : 408, boxShadow: '0 30px 80px -10px rgb(0 0 0 / .6)', borderRadius: 8, overflow: 'hidden' }}>{i.design ? <Card i={i} /> : <div style={{ width: 408, height: 570, position: 'relative' }}><div style={{ transform: 'scale(.85)', transformOrigin: '0 0' }}><InviteCard i={i} /></div></div>}</div>
  </div>
)

/** Everything a guest sees, set in one place. Used for a new page and for changing one. */
function Editor({ i, patch }: { i: Invite; patch: (p: Partial<Invite>) => void }) {
  return <>
    {i.design ? <Group title="Design"><p className="text-[15px] muted">Guests see your Simcha Studio design.</p><button type="button" className="btn btn-ghost btn-sm justify-self-start" onClick={() => patch({ design: '' })}>Use a card from here</button><p className="text-[15px] muted">Colors of the page</p><ThemePicker piece="invitation" value={i.theme} onChange={(theme) => patch({ theme })} /></Group>
      : <Group title="Design"><ThemePicker piece="invitation" value={i.theme} onChange={(theme) => patch({ theme })} /></Group>}
    <Group title="The simcha">
      <L label="Occasion"><select className="input" value={i.occasion} onChange={(e) => { const o = OCCASIONS[e.target.value]; patch({ occasion: e.target.value, lineHe: o[1], lineEn: o[2], ...(i.theme === OCCASION_DESIGN[i.occasion] ? { theme: OCCASION_DESIGN[e.target.value] } : {}) }) }}>{Object.entries(OCCASIONS).map(([k, o]) => <option key={k} value={k}>{o[0]}</option>)}</select></L>
      <L label="Names in Hebrew"><textarea className="input he text-right" dir="rtl" rows={2} maxLength={120} value={i.he} onChange={(e) => patch({ he: e.target.value })} /></L>
      <L label="Names in English"><textarea className="input" rows={2} maxLength={120} value={i.en} onChange={(e) => patch({ en: e.target.value })} /></L>
      {!i.design && <><L label="Line above the Hebrew names"><input className="input he text-right" dir="rtl" maxLength={120} value={i.lineHe} onChange={(e) => patch({ lineHe: e.target.value })} /></L>
      <L label="Line above the English names"><input className="input" maxLength={120} value={i.lineEn} onChange={(e) => patch({ lineEn: e.target.value })} /></L></>}
      <div className="grid grid-cols-2 gap-3"><L label="Date"><input type="date" className="input" value={i.date} onChange={(e) => patch({ date: e.target.value })} /></L><L label="Time"><input type="time" className="input" value={i.time} onChange={(e) => patch({ time: e.target.value })} /></L></div>
      <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={i.afterSunset} onChange={(e) => patch({ afterSunset: e.target.checked })} />After sunset (next Hebrew date)</label>
      <L label="Hall"><input className="input" dir="auto" maxLength={120} value={i.place} onChange={(e) => patch({ place: e.target.value })} /></L>
      <L label="Address"><input className="input" dir="auto" maxLength={200} value={i.address} onChange={(e) => patch({ address: e.target.value })} /></L>
    </Group>
    <Group title="What guests answer">
      <Seg label="Language of the page" value={i.lang} onChange={(lang) => patch({ lang })} options={[['en', 'English'], ['he', 'עברית'], ['yi', 'אידיש']]} />
      <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={i.split} onChange={(e) => patch({ split: e.target.checked })} />Count men, women and children apart</label>
      <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={i.phone} onChange={(e) => patch({ phone: e.target.checked })} />Ask for a phone number</label>
      <L label="Last day to reply (optional)"><input type="date" className="input" value={i.until} onChange={(e) => patch({ until: e.target.value })} /></L>
    </Group>
  </>
}

export default function Rsvp() {
  const { state: i, patch, reset } = useToolState<Invite>('rsvp', INVITE)
  const { user, ready } = useVisitor(), accounts = !!useSite().bundle.settings.accounts_enabled
  const [params, setParams] = useSearchParams(), eventId = params.get('event') ?? ''
  const [events, setEvents] = useState<RsvpEvent[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  // Opened from a Simcha Studio design: that design is the invitation
  useEffect(() => {
    const d = params.get('design'); if (!d || !isUuid(d)) return
    const title = (params.get('title') ?? '').slice(0, 120)
    patch({ design: d, ...(title ? /[֐-׿]/.test(title) ? { he: title, en: '' } : { en: title, he: '' } : {}) })
    setParams({}, { replace: true })
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = useCallback(() => api.list().then((x) => { setEvents(x); setError('') }).catch((e: Error) => setError(e.message)), [])
  useEffect(() => { if (user) refresh(); else setEvents(null) }, [user?.id, refresh])
  const current = events?.find((e) => e.id === eventId)

  const create = async () => {
    setBusy(true); setError('')
    try { const id = await api.create(readInvite(i)); logEvent('share', 'RSVP page'); await refresh(); setParams({ event: id, new: '1' }); scrollTo({ top: 0 }) }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  if (eventId && user) return current
    ? <Dashboard key={current.id} e={current} onChange={refresh} onBack={() => setParams({})} />
    : <div className="grid min-h-60 place-content-center justify-items-center gap-4 text-center"><p className="text-[17px] muted" role="status">{error || (events ? 'This page isn’t in your account.' : 'Opening…')}</p>{(events || error) && <button className="btn btn-ghost" onClick={() => setParams({})}>All my pages</button>}</div>
  return (
    <>
      {events && events.length > 0 && (
        <div className="mb-10"><h2 className="mb-4 text-[20px] font-[620]">Your pages</h2>
          <div className="flex gap-4 overflow-x-auto pb-3" data-lenis-prevent>{events.map((e) => (
            <button key={e.id} className="group w-44 shrink-0 text-start" onClick={() => setParams({ event: e.id })}>
              <span className="block transition-transform duration-500 group-hover:-translate-y-1"><Card i={e.details} /></span>
              <span dir="auto" className="mt-3 block truncate text-[16px] font-[560]">{e.title}</span><span className="text-[14px] muted">{e.closed ? 'Closed' : 'See replies'}</span>
            </button>))}</div>
        </div>
      )}
      <ToolLayout
        wideControls
        actions={<>
          {ready && !user ? <Link className={cn('btn btn-primary', !accounts && 'pointer-events-none opacity-50')} to={`/account?next=${encodeURIComponent('/tools/rsvp')}`} onClick={() => tab.set('tool:rsvp', i)}>Sign in free to get your link</Link>
            : <button className="btn btn-primary" disabled={busy || !user || !titleOf(i)} onClick={create}>{busy ? 'Making your page…' : 'Make my page'}</button>}
          <ResetButton onReset={reset} />
          {error && <p role="alert" className="w-full text-[15px] text-[var(--bad)]">{error}</p>}
        </>}
        controls={<Editor i={i} patch={patch} />}
      >
        <div className="relative overflow-hidden rounded-[30px] px-5 py-10 md:py-16" style={{ background: themeFor(i.theme, 'invitation').base }}>
          <div aria-hidden className="absolute inset-[-10%] opacity-80 blur-[30px]"><img src={artUrl(themeFor(i.theme, 'invitation').id, 'invitation', true)} alt="" className="h-full w-full object-cover" /></div>
          <div className="relative mx-auto w-full max-w-[400px]"><Card i={i} /></div>
        </div>
        <p className="mx-auto mt-6 max-w-[56ch] text-center text-[15px] leading-relaxed muted">Guests open a sealed envelope, see your invitation and reply in a tap. They need no account. You sign in, so only you see who’s coming.</p>
      </ToolLayout>
    </>
  )
}

const FILTERS: ['all' | Status, string][] = [['all', 'All'], ['yes', 'Coming'], ['maybe', 'Maybe'], ['no', 'No']]
const WORD: Record<Status, string> = { yes: 'Coming', maybe: 'Maybe', no: 'Not coming' }

function Dashboard({ e, onChange, onBack }: { e: RsvpEvent; onChange: () => Promise<void>; onBack: () => void }) {
  const nav = useNavigate(), [params, setParams] = useSearchParams()
  const [list, setList] = useState<Reply[] | null>(null), [error, setError] = useState(''), [filter, setFilter] = useState<'all' | Status>('all'), [find, setFind] = useState('')
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState<Invite>(e.details), [adding, setAdding] = useState(false), [busy, setBusy] = useState(false)
  const [link, setLink] = useState(e.details.link ?? ''), [making, setMaking] = useState(false), [copied, setCopied] = useState(false), shot = useRef<HTMLDivElement>(null)
  const full = `${location.origin}/rsvp/${e.id}`, url = link || full, qr = useQrDataUrl(url, { size: 800, ecl: 'L' }), split = e.details.split
  const load = useCallback(() => api.replies(e.id).then((x) => { setList(x); setError('') }).catch((x: Error) => setError(x.message)), [e.id])
  // New replies show up by themselves while the page is being looked at
  useEffect(() => {
    load(); const go = () => { if (document.visibilityState === 'visible') load() }
    const t = setInterval(go, 30_000); document.addEventListener('visibilitychange', go)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go) }
  }, [load])
  // The short link, with the invitation as its picture. Made once, and again when the invitation changes.
  useEffect(() => {
    if (e.details.link) { setLink(e.details.link); return }
    let on = true; setMaking(true)
    const t = setTimeout(async () => {
      const u = await makeShortLink(`/rsvp/${e.id}`, e.title, 'Tap to open the invitation and reply.', shot.current)
      if (!on) return
      setMaking(false)
      if (u) { setLink(u); api.update(e.id, { details: { ...e.details, link: u } }).then(onChange).catch(() => {}) }
    }, e.details.design ? 2500 : 500)
    return () => { on = false; clearTimeout(t) }
  }, [e.id, e.title, e.details.link]) // eslint-disable-line react-hooks/exhaustive-deps

  const t = useMemo(() => totalsOf(list ?? []), [list])
  const shown = useMemo(() => (list ?? []).filter((r) => (filter === 'all' || r.status === filter) && (!find || `${r.name} ${r.note} ${r.phone}`.toLowerCase().includes(find.toLowerCase()))), [list, filter, find])
  const act = async (f: () => Promise<unknown>) => { setBusy(true); setError(''); try { await f() } catch (x) { setError((x as Error).message) } finally { setBusy(false) } }
  const cards = () => { // one card for each reply that is coming
    const names = (list ?? []).filter((r) => r.status === 'yes').reverse().map((r) => r.name.replace(/[\r\n\t]/g, ' '))
    const now = tab.get<Record<string, unknown>>('tool:place-cards', {})
    tab.set('tool:place-cards', { ...now, names: names.join('\n'), theme: e.details.theme }); nav('/tools/place-cards')
  }
  if (editing) return (
    <ToolLayout wideControls
      actions={<><button className="btn btn-primary btn-sm" disabled={busy || !titleOf(draft)} onClick={() => act(async () => { await api.update(e.id, { title: titleOf(draft), details: { ...readInvite(draft), link: undefined } }); setEditing(false); await onChange() })}>{busy ? 'Saving…' : 'Save changes'}</button><button className="btn btn-ghost btn-sm" onClick={() => { setDraft(e.details); setEditing(false) }}>Cancel</button>{error && <p role="alert" className="text-[15px] text-[var(--bad)]">{error}</p>}</>}
      controls={<Editor i={draft} patch={(p) => setDraft((x) => ({ ...x, ...p }))} />}><div className="mx-auto max-w-[420px]"><Card i={draft} /></div></ToolLayout>
  )
  return (
    <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="grid content-start gap-5 lg:sticky lg:top-24 lg:self-start">
        <button className="inline-flex min-h-11 items-center gap-2 justify-self-start text-[16px] muted hover:text-[var(--fg)]" onClick={onBack}><IconArrow className="rotate-180" width={18} />All my pages</button>
        <div className="mx-auto w-full max-w-[250px] lg:max-w-none"><Card i={e.details} /></div>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => { setDraft(e.details); setEditing(true) }}>Change</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(async () => { await api.update(e.id, { closed: !e.closed }); await onChange() })}>{e.closed ? 'Open replies' : 'Close replies'}</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { if (await confirmDialog({ title: 'Delete this page?', body: 'The page and every reply will be deleted for good.', action: 'Delete' })) act(async () => { await api.remove(e.id); await onChange(); onBack() }) }}><IconTrash width={15} />Delete</button>
        </div>
      </aside>
      <div className="grid min-w-0 content-start gap-8">
        <section className="tile rounded-[28px] p-5 md:p-7">
          <h2 className="text-[clamp(1.5rem,3vw,2rem)] font-[600] tracking-[-0.03em]">{params.get('new') ? 'Your page is ready. Send it out.' : 'Send your page'}</h2>
          <div className="mt-5 flex gap-2"><input readOnly className="input !text-[16px]" aria-label="Link to your page" value={making ? 'Making your link…' : url.replace(/^https?:\/\//, '')} onFocus={(x) => x.target.select()} /><button className="btn btn-primary shrink-0" disabled={making} onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600) }}>{copied ? 'Copied' : 'Copy'}</button></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className={cn('btn btn-ghost btn-sm', making && 'pointer-events-none opacity-50')} href={whatsappUrl(`${e.title}\n${url}`)} target="_blank" rel="noopener noreferrer"><IconWhatsApp width={16} />WhatsApp</a>
            <a className="btn btn-ghost btn-sm" href={full} target="_blank" rel="noopener noreferrer">See it as a guest</a>
            {qr && <button className="btn btn-ghost btn-sm" disabled={making} onClick={async () => downloadBlob(await dataUrlToBlob(qr), 'rsvp-qr-code.png')}><IconQr width={16} />QR code</button>}
          </div>
        </section>
        <section aria-label="Totals">
          <div className="flex flex-wrap items-end gap-x-12 gap-y-6">
            <div><div className="text-[clamp(5rem,14vw,9rem)] font-[560] leading-[.82] tracking-[-0.07em] tabular-nums">{list ? t.people : '–'}</div><div className="mt-4 text-[18px] muted">{t.people === 1 ? 'person is coming' : 'people are coming'}</div></div>
            <dl className="flex flex-wrap gap-x-8 gap-y-4 pb-1">{([...(split ? [['Men', t.men], ['Women', t.women], ['Children', t.children]] : [['Families', t.yes]]), ['Maybe', t.maybe], ['Not coming', t.no]] as [string, number][]).map(([k, v]) => <div key={k}><dd className="text-[30px] font-[560] tabular-nums tracking-[-0.03em]">{v}</dd><dt className="text-[15px] muted">{k}</dt></div>)}</dl>
          </div>
        </section>
        {error && <p role="alert" className="text-[16px] text-[var(--bad)]">{error}</p>}
        <section className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" onClick={() => setAdding((x) => !x)}><IconPlus width={16} />Add a reply</button>
            <button className="btn btn-ghost btn-sm" disabled={!list?.length} onClick={() => downloadBlob(new Blob([csvOf(list!, split)], { type: 'text/csv;charset=utf-8' }), 'guest-replies.csv')}><IconDownload width={16} />Spreadsheet</button>
            <button className="btn btn-ghost btn-sm" disabled={!t.yes} onClick={cards}>Make place cards</button>
          </div>
          {adding && <AddReply split={split} busy={busy} onClose={() => setAdding(false)} onAdd={(r) => act(async () => { await api.add(e.id, r); setAdding(false); await load() })} />}
          {list && list.length > 0 && <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"><input className="input" type="search" dir="auto" aria-label="Find a guest" placeholder="Find a guest" value={find} onChange={(x) => setFind(x.target.value)} /><Seg label="Show" value={filter} onChange={setFilter} options={FILTERS} /></div>}
          {list?.length === 0 && <p className="py-10 text-center text-[17px] muted">Replies will show up here by themselves.</p>}
          <ul className="grid">{shown.map((r) => (
            <li key={r.id} className="flex items-start gap-4 border-t py-4 hairline">
              <span className={cn('mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-[17px] font-[620] tabular-nums', r.status === 'yes' ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--surface-2)] muted')} title={WORD[r.status]}>{r.status === 'no' ? '–' : r.men + r.women + r.children || '?'}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[18px] font-[560] [overflow-wrap:anywhere]"><bdi>{r.name}</bdi></div>
                <div className="text-[15px] muted">{WORD[r.status]}{split && r.status !== 'no' && r.men + r.women + r.children > 0 && `: ${[[r.men, 'men'], [r.women, 'women'], [r.children, 'children']].filter(([n]) => n).map(([n, w]) => `${n} ${n === 1 ? { men: 'man', women: 'woman', children: 'child' }[w as 'men'] : w}`).join(', ')}`}{r.by_host && ' · added by you'}</div>
                {r.phone && <a dir="ltr" className="inline-flex min-h-9 items-center text-[15px] underline underline-offset-4" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{r.phone}</a>}
                {r.note && <p className="mt-1.5 whitespace-pre-wrap text-[16px] leading-relaxed [overflow-wrap:anywhere]"><bdi>{r.note}</bdi></p>}
              </div>
              <button className="btn-icon shrink-0" aria-label={`Delete the reply from ${r.name}`} disabled={busy} onClick={async () => { if (await confirmDialog({ title: 'Delete this reply?', body: r.name, action: 'Delete' })) act(async () => { await api.drop(r.id); await load() }) }}><IconTrash width={17} /></button>
            </li>))}</ul>
          {list && list.length > 0 && !shown.length && <p className="py-8 text-center text-[16px] muted">No one here.</p>}
        </section>
      </div>
      {!e.details.link && createPortal(<div aria-hidden className="pointer-events-none fixed left-[-20000px] top-0 h-[630px] w-[1200px] overflow-hidden"><div ref={shot} className="h-[630px] w-[1200px]"><Preview i={e.details} /></div></div>, document.body)}
    </div>
  )
}

/** For the uncle who answers by phone. */
function AddReply({ split, busy, onAdd, onClose }: { split: boolean; busy: boolean; onAdd: (r: Pick<Reply, 'name' | 'status' | 'men' | 'women' | 'children'>) => void; onClose: () => void }) {
  const [r, setR] = useState({ name: '', status: 'yes' as Status, men: split ? 0 : 1, women: 0, children: 0 })
  const num = (k: 'men' | 'women' | 'children', label: string) => <L label={label}><input type="number" inputMode="numeric" min={0} max={50} className="input" value={r[k]} onChange={(e) => setR({ ...r, [k]: Math.max(0, Math.min(50, Math.round(Number(e.target.value) || 0))) })} /></L>
  const go = (e: FormEvent) => { e.preventDefault(); onAdd(r.status === 'no' ? { ...r, name: r.name.trim(), men: 0, women: 0, children: 0 } : { ...r, name: r.name.trim() }) }
  return (
    <form onSubmit={go} className="tile grid gap-4 rounded-[24px] p-5">
      <div className="flex items-center justify-between"><h3 className="text-[18px] font-[600]">Add a reply</h3><button type="button" className="btn-icon" aria-label="Close" onClick={onClose}><IconClose width={18} /></button></div>
      <L label="Name"><input className="input" dir="auto" maxLength={80} autoFocus required value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} /></L>
      <Seg label="Reply" value={r.status} onChange={(status) => setR({ ...r, status })} options={[['yes', 'Coming'], ['maybe', 'Maybe'], ['no', 'Not coming']]} />
      {r.status !== 'no' && (split ? <div className="grid grid-cols-3 gap-3">{num('men', 'Men')}{num('women', 'Women')}{num('children', 'Children')}</div> : num('men', 'How many'))}
      <button className="btn btn-primary justify-self-start" disabled={busy || !r.name.trim()}>Add</button>
    </form>
  )
}
