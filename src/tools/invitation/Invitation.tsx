import { useRef } from 'react'
import '../fonts'
import { FONTS, fontFamily, HEBREW_FONT } from '../fonts'
import { CopySettings, ExportButtons, Group, L, ResetButton, Seg, ShareLink, TemplatePicker, ToolLayout, useBusy, useToolState } from '../kit'
import { useToolTemplates } from '../templates'
import { hebrewDate } from '../hebrew'
import { exportNodePdf, exportNodePng, loadImage, readFileAsDataUrl } from '@/lib/download'
import { cn } from '@/lib/utils'

type Layout = 'classic' | 'arch' | 'modern' | 'photo'
interface Cfg {
  layout: Layout; lang: 'en' | 'he' | 'both'
  hostLine: string; names: string; requestLine: string; dateText: string; time: string; venue: string; address: string; notes: string; rsvp: string
  heHost: string; heNames: string; heRequest: string; heDate: string; heVenue: string
  date: string; afterSunset: boolean
  bg: string; fg: string; accent: string; font: string; photo: string | null
}

const PALETTES: [string, string, string, string][] = [
  ['Ivory', '#f7f2e8', '#3b2f22', '#a88445'], ['Black tie', '#0b0b0c', '#f2efe9', '#c6a664'], ['Sage', '#e8eee4', '#24362a', '#6f8c62'],
  ['Blush', '#f7e9e7', '#4a2b2e', '#c17f84'], ['Navy', '#13213d', '#f4ecdc', '#d1ad66'], ['Paper', '#ffffff', '#111111', '#7d7d82'],
]

const inWeeks = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n * 7); return d.toISOString().slice(0, 10) }
const DEFAULTS: Cfg = {
  layout: 'classic', lang: 'both',
  hostLine: 'Together with their families', names: 'Sarah Cohen\n&\nDavid Levi', requestLine: 'request the pleasure of your company at their wedding',
  dateText: '', time: 'Chuppah at 6:30 in the evening', venue: 'The Grand Ballroom', address: '123 Main Street, New York', notes: 'Dinner and dancing to follow', rsvp: 'Kindly reply by email or phone',
  heHost: 'בשבח והודיה להשי״ת', heNames: 'שרה ודוד', heRequest: 'הננו מתכבדים להזמינכם להשתתף בשמחת נישואי צאצאינו', heDate: '', heVenue: '',
  date: inWeeks(10), afterSunset: false, bg: PALETTES[0][1], fg: PALETTES[0][2], accent: PALETTES[0][3], font: 'cormorant', photo: null,
}

function Card({ c }: { c: Cfg }) {
  const ff = fontFamily(c.font)
  const g = new Date(c.date + 'T12:00')
  const dateText = c.dateText || g.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const heDate = c.heDate || hebrewDate(c.date, c.afterSunset).he
  const showEn = c.lang !== 'he', showHe = c.lang !== 'en'
  const he = (
    <div dir="rtl" className="grid gap-[1.2cqw]" style={{ fontFamily: HEBREW_FONT }}>
      {c.heHost && <div className="text-[2.4cqw] opacity-80">{c.heHost}</div>}
      {c.heRequest && <div className="text-[2.9cqw] leading-snug">{c.heRequest}</div>}
      {c.heNames && <div className="text-[6.5cqw] font-[600] leading-tight" style={{ color: c.accent }}>{c.heNames}</div>}
      <div className="text-[3cqw]">{heDate}</div>
      {c.heVenue && <div className="text-[2.8cqw]">{c.heVenue}</div>}
    </div>
  )
  const en = (
    <div className="grid gap-[1.6cqw]" style={{ fontFamily: ff }}>
      {c.hostLine && <div className="text-[2.6cqw] tracking-[0.12em] opacity-75">{c.hostLine.toUpperCase()}</div>}
      <div className={cn('whitespace-pre-line leading-[1.05]', c.font === 'script' ? 'text-[9cqw]' : 'text-[7.4cqw]')} style={{ color: c.accent }}>{c.names}</div>
      {c.requestLine && <div className="mx-auto max-w-[80%] text-[3cqw] italic leading-snug">{c.requestLine}</div>}
      <div className="mt-[1cqw] text-[3.2cqw] tracking-[0.06em]">{dateText}</div>
      {c.time && <div className="text-[2.7cqw] opacity-80">{c.time}</div>}
      {(c.venue || c.address) && <div className="mt-[1cqw]"><div className="text-[3.2cqw]">{c.venue}</div><div className="text-[2.5cqw] opacity-75">{c.address}</div></div>}
      {c.notes && <div className="text-[2.6cqw] italic opacity-80">{c.notes}</div>}
      {c.rsvp && <div className="mt-[1cqw] text-[2.2cqw] tracking-[0.1em] opacity-70">{c.rsvp.toUpperCase()}</div>}
    </div>
  )
  const body = (
    <div className="grid gap-[4cqw]">
      {showHe && he}
      {showHe && showEn && <div aria-hidden className="mx-auto h-px w-[20%]" style={{ background: c.accent }} />}
      {showEn && en}
    </div>
  )
  return (
    <div className="relative aspect-[5/7] w-full overflow-hidden [container-type:inline-size]" style={{ background: c.bg, color: c.fg }}>
      {c.layout === 'classic' && <div aria-hidden className="absolute inset-[3.5cqw] border" style={{ borderColor: c.accent }}><div className="absolute inset-[1cqw] border" style={{ borderColor: c.accent + '66' }} /></div>}
      {c.layout === 'arch' && <div aria-hidden className="absolute bottom-[4cqw] left-[8cqw] right-[8cqw] top-[4cqw] rounded-t-[50cqw] border-[0.4cqw]" style={{ borderColor: c.accent }} />}
      {c.layout === 'modern' && <div aria-hidden className="absolute bottom-0 left-0 top-0 w-[2cqw]" style={{ background: c.accent }} />}
      {c.layout === 'photo' && c.photo && <div className="absolute inset-x-0 top-0 h-[38%]"><img src={c.photo} alt="" className="h-full w-full object-cover" /><div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, transparent 40%, ${c.bg})` }} /></div>}
      <div className={cn('relative flex h-full flex-col justify-center px-[12cqw] text-center', c.layout === 'modern' && 'items-start !text-left', c.layout === 'photo' && c.photo && 'justify-end pb-[10cqw]', c.layout === 'arch' && 'pt-[12cqw]')}>{body}</div>
    </div>
  )
}

export default function Invitation() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('invitation', DEFAULTS, { fromHash: true })
  const card = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const templates = useToolTemplates<Cfg>('invitation')
  const upload = async (f?: File) => {
    if (!f) return
    const img = await loadImage(await readFileAsDataUrl(f))
    const s = Math.min(1, 1600 / Math.max(img.width, img.height))
    const cv = document.createElement('canvas'); cv.width = img.width * s; cv.height = img.height * s
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height)
    patch({ photo: cv.toDataURL('image/jpeg', 0.86), layout: 'photo' })
  }
  const { photo: _p, ...shareable } = c
  const auto = hebrewDate(c.date, c.afterSunset)
  return (
    <ToolLayout
      wideControls
      actions={<>
        <ShareLink path="/tools/invitation" data={shareable} title="Invitation" preview={<div className="flex h-full w-full items-center justify-center" style={{ background: `linear-gradient(135deg, ${c.bg}, ${c.fg}22)` }}><div className="w-[420px] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)]"><Card c={{ ...c, photo: null }} /></div></div>} />
        <ExportButtons busy={busy} onPng={() => run(() => exportNodePng(card.current!, 'invitation.png', 3))} onPdf={() => run(() => exportNodePdf(card.current!, 'invitation.pdf', 3, [360, 504]))} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <TemplatePicker templates={templates} onPick={(t) => patch(t)} />
        <Group title="Design">
          <Seg label="Layout" value={c.layout} onChange={(v) => set('layout', v)} options={[['classic', 'Classic'], ['arch', 'Arch'], ['modern', 'Modern'], ['photo', 'Photo']]} />
          <Seg label="Language" value={c.lang} onChange={(v) => set('lang', v)} options={[['both', 'Both'], ['en', 'English'], ['he', 'עברית']]} />
          <div className="flex flex-wrap gap-2">{PALETTES.map(([n, bg, fg, ac]) => <button key={n} type="button" title={n} aria-label={`${n} palette`} onClick={() => patch({ bg, fg, accent: ac })} className="h-9 w-9 rounded-full ring-1 ring-[var(--line)]" style={{ background: `linear-gradient(135deg, ${bg} 50%, ${ac} 50%)` }} />)}</div>
          <div className="grid grid-cols-3 gap-2">
            <L label="Paper"><input type="color" className="input" value={c.bg} onChange={(e) => set('bg', e.target.value)} /></L>
            <L label="Ink"><input type="color" className="input" value={c.fg} onChange={(e) => set('fg', e.target.value)} /></L>
            <L label="Accent"><input type="color" className="input" value={c.accent} onChange={(e) => set('accent', e.target.value)} /></L>
          </div>
          <L label="English font"><select className="input" value={c.font} onChange={(e) => set('font', e.target.value)}>{FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></L>
          <L label="Photo (stays on your device)"><input type="file" accept="image/*" className="input !py-2" onChange={(e) => upload(e.target.files?.[0])} /></L>
          {c.photo && <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ photo: null, layout: 'classic' })}>Remove photo</button>}
        </Group>
        <Group title="Date">
          <L label="Date"><input type="date" className="input" value={c.date} onChange={(e) => set('date', e.target.value)} /></L>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.afterSunset} onChange={(e) => set('afterSunset', e.target.checked)} />Event is after sunset (use next Hebrew date)</label>
          <p className="text-xs muted">Hebrew date: <span className="he" dir="rtl">{auto.he}</span> · {auto.en}</p>
        </Group>
        {c.lang !== 'he' && (
          <Group title="English text">
            <L label="Opening line"><input className="input" value={c.hostLine} onChange={(e) => set('hostLine', e.target.value)} /></L>
            <L label="Names (new line for each)"><textarea className="input" rows={3} value={c.names} onChange={(e) => set('names', e.target.value)} /></L>
            <L label="Invitation line"><textarea className="input" rows={2} value={c.requestLine} onChange={(e) => set('requestLine', e.target.value)} /></L>
            <L label="Date wording (blank = automatic)"><input className="input" value={c.dateText} onChange={(e) => set('dateText', e.target.value)} placeholder="e.g. Sunday, the fifth of May" /></L>
            <L label="Time"><input className="input" value={c.time} onChange={(e) => set('time', e.target.value)} /></L>
            <L label="Venue"><input className="input" value={c.venue} onChange={(e) => set('venue', e.target.value)} /></L>
            <L label="Address"><input className="input" value={c.address} onChange={(e) => set('address', e.target.value)} /></L>
            <L label="Note"><input className="input" value={c.notes} onChange={(e) => set('notes', e.target.value)} /></L>
            <L label="RSVP"><input className="input" value={c.rsvp} onChange={(e) => set('rsvp', e.target.value)} /></L>
          </Group>
        )}
        {c.lang !== 'en' && (
          <Group title="טקסט בעברית">
            {(['heHost', 'heRequest', 'heNames', 'heVenue'] as const).map((k) => (
              <L key={k} label={{ heHost: 'פתיחה', heRequest: 'שורת הזמנה', heNames: 'שמות', heVenue: 'מקום' }[k]}><input dir="rtl" className="input he text-right" value={c[k]} onChange={(e) => set(k, e.target.value)} /></L>
            ))}
            <L label="תאריך (ריק = אוטומטי)"><input dir="rtl" className="input he text-right" value={c.heDate} placeholder={auto.he} onChange={(e) => set('heDate', e.target.value)} /></L>
          </Group>
        )}
        <CopySettings data={shareable} />
      </>}
    >
      <div className="mx-auto max-w-[560px] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)]" ref={card}><Card c={c} /></div>
    </ToolLayout>
  )
}
