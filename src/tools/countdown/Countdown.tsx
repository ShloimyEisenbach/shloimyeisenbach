import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import '../fonts'
import { FONTS, fontFamily, hasHebrew } from '../fonts'
import { hebrewFont, HEBREW_FONTS } from './hebrewFonts'
import { CopySettings, ExportButtons, FullscreenButton, Group, L, ResetButton, Seg, ShareLink, TemplatePicker, ToolLayout, useBusy, useFullscreen, useToolState } from '../kit'
import { diffParts, localTz, TIMEZONES, zonedToUtc } from '../time'
import { BACKGROUNDS, BACKGROUND_GROUPS, backgroundFor, findBackground, type Background, type BackgroundGroup } from './backgrounds'
import { dateText, doneText, isRtl, LABELS, type CountLang } from './labels'
import { PhotoCard } from './PhotoCard'
import { useToolTemplates } from '../templates'
import { exportNodePng } from '@/lib/download'
import { cn } from '@/lib/utils'
import { QrImage } from '@/components/Qr'
import { shareUrl } from '@/lib/share'
import { IconPin } from '@/components/Icons'
import { addressLine, directions, findMapLink } from '@/lib/places'

const EVENTS = {
  wedding: { label: 'Wedding', title: 'Our Wedding', he: 'חתונה' },
  engagement: { label: 'Engagement', title: 'Our Engagement', he: 'אירוסין' },
  'bar-mitzvah': { label: 'Bar Mitzvah', title: 'Bar Mitzvah', he: 'בר מצוה' },
  'bat-mitzvah': { label: 'Bas Mitzvah', title: 'Bas Mitzvah', he: 'בת מצוה' },
  birthday: { label: 'Birthday', title: 'Birthday', he: 'יום הולדת' },
  party: { label: 'Party', title: 'The Party', he: 'שמחה' },
  vacation: { label: 'Vacation', title: 'Vacation', he: 'חופשה' },
  custom: { label: 'Custom', title: 'Something special', he: '' },
} as const
type EventKey = keyof typeof EVENTS

export const COUNTDOWN_THEMES = {
  midnight: { label: 'Midnight silver', bg: '#000000', fg: '#f5f5f7', accent: '#b9bec6', pattern: 'rings' },
  ivory: { label: 'Ivory & gold', bg: '#f7f2e8', fg: '#3b2f22', accent: '#b08a4a', pattern: 'frame' },
  blush: { label: 'Blush', bg: '#f6e6e4', fg: '#4a2c2f', accent: '#c47f84', pattern: 'arch' },
  navy: { label: 'Navy & gold', bg: '#0f1b33', fg: '#f3ead7', accent: '#d4b06a', pattern: 'frame' },
  garden: { label: 'Garden', bg: '#e9efe6', fg: '#1f3326', accent: '#6c8a5f', pattern: 'arch' },
  minimal: { label: 'Minimal white', bg: '#ffffff', fg: '#111111', accent: '#8a8a8e', pattern: 'none' },
} as const
type ThemeKey = keyof typeof COUNTDOWN_THEMES

interface Cfg {
  event: EventKey; title: string; names: string; hebrew: string; message: string
  date: string; time: string; tz: string
  address: string; waze: string; maps: string
  theme: ThemeKey; bg: string; fg: string; accent: string; font: string; heFont: string
  labels: CountLang; showSeconds: boolean; showQr: boolean
  /** Photo background id, or '' for the plain color styles. `picked`: its maker chose the look, so the event type no longer changes it. */
  photo: string; picked: boolean
}

const inMonths = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10) }
/** Everything a photo background sets. A title font someone chose themselves stays. */
const photoLook = (b: Background, font: string) => ({ photo: b.id, bg: b.fallback, fg: b.textColor, accent: b.accentColor, font: ['playfair', 'inter'].includes(font) ? (b.titleFont === 'serif' ? 'playfair' : 'inter') : font })

const DEFAULTS: Cfg = { event: 'wedding', title: 'Our Wedding', names: 'Sarah & David', hebrew: 'בשעה טובה ומוצלחת', message: 'We can’t wait to celebrate with you', date: inMonths(3), time: '18:30', tz: localTz(), address: '', waze: '', maps: '', theme: 'ivory', ...photoLook(backgroundFor('wedding'), 'playfair'), heFont: 'keter', labels: 'en', showSeconds: true, showQr: false, picked: false }
function pick(t: ThemeKey) { const x = COUNTDOWN_THEMES[t]; return { bg: x.bg, fg: x.fg, accent: x.accent } }

/** Countdowns made before the photo backgrounds keep their colors and plain style. */
const upgrade = (s: Partial<Cfg>): Partial<Cfg> => ('photo' in s ? s : { photo: '', picked: true, ...pick(s.theme && s.theme in COUNTDOWN_THEMES ? s.theme : 'ivory'), ...s })

function useNow(active = true) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!active) return; const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i) }, [active])
  return now
}

/** Waze and Google Maps buttons in the card's own colors. */
function Directions({ c, solid = true }: { c: Cfg; solid?: boolean }) {
  const to = directions(c)
  const links = [['Waze', to.waze], ['Google Maps', to.google]].filter((x): x is [string, string] => !!x[1])
  if (!links.length) return null
  return (
    <div className={cn('flex flex-wrap justify-center gap-2 font-sans', solid ? 'mt-5' : 'mt-2.5')}>
      {links.map(([app, href]) => <a key={app} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Directions in ${app}`} className="inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-transform active:scale-[.97]" style={{ borderColor: `color-mix(in srgb, ${c.fg} 33%, transparent)`, color: c.fg, background: solid ? c.bg : `color-mix(in srgb, ${c.bg} 70%, transparent)` }}><IconPin width={16} />{app}</a>)}
    </div>
  )
}

/** `live` adds the directions buttons; pictures of the card leave them out. */
export function CountdownCard({ c, now, big, qrUrl, live }: { c: Cfg; now: number; big?: boolean; qrUrl?: string; live?: boolean }) {
  const target = useMemo(() => zonedToUtc(c.date, c.time, c.tz), [c.date, c.time, c.tz])
  const p = diffParts(target - now)
  const photo = findBackground(c.photo)
  if (photo) return <PhotoCard c={c} photo={photo} parts={p} big={big} qrUrl={qrUrl} directions={live ? (under) => <Directions c={under ? { ...c, fg: 'var(--fg)', bg: 'transparent' } : c} solid={false} /> : undefined} />
  const theme = COUNTDOWN_THEMES[c.theme] || COUNTDOWN_THEMES.ivory
  const units = [p.days, p.hours, p.minutes, ...(c.showSeconds ? [p.seconds] : [])]
  const when = dateText(c, c.labels)
  const ff = fontFamily(c.font), he = hebrewFont(c.heFont)
  const heLine = (t: string, show = false) => (hasHebrew(t) ? { fontFamily: show ? he.show : he.text, fontStyle: 'normal' } : undefined)
  return (
    <div className={cn('relative flex flex-col items-center justify-center overflow-clip text-center [container-type:inline-size]', big ? 'h-full w-full px-6' : 'aspect-[4/5] w-full rounded-[28px] px-9 py-12 sm:aspect-[16/11]')} style={{ background: c.bg, color: c.fg, fontFamily: ff }}>
      {theme.pattern === 'frame' && <div aria-hidden className="pointer-events-none absolute inset-4 rounded-[18px] border sm:inset-6" style={{ borderColor: c.accent + '88' }}><div className="absolute inset-2 rounded-[12px] border" style={{ borderColor: c.accent + '44' }} /></div>}
      {theme.pattern === 'arch' && <div aria-hidden className="pointer-events-none absolute left-1/2 top-[6%] h-[88%] w-[78%] -translate-x-1/2 rounded-t-full border" style={{ borderColor: c.accent + '99' }} />}
      {theme.pattern === 'rings' && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(circle at 50% 120%, ${c.accent}33, transparent 60%)` }}><div className="absolute left-1/2 top-1/2 aspect-square w-[120%] -translate-x-1/2 -translate-y-1/2 rounded-full border" style={{ borderColor: c.accent + '22' }} /><div className="absolute left-1/2 top-1/2 aspect-square w-[85%] -translate-x-1/2 -translate-y-1/2 rounded-full border" style={{ borderColor: c.accent + '33' }} /></div>}
      <div className="relative">
        {c.hebrew && <div className="he mb-2 text-[clamp(.9rem,2cqw,1.2rem)]" dir="rtl" style={{ fontFamily: he.show, color: c.accent }}>{c.hebrew}</div>}
        <div className={cn('tracking-[0.18em]', big ? 'text-[clamp(.9rem,1.6cqw,1.2rem)]' : 'text-[clamp(.7rem,1.4cqw,.85rem)]')} style={{ color: c.accent }}>{c.title.toUpperCase()}</div>
        <div className={cn('mt-2 leading-[1.05]', c.font === 'script' ? 'text-[clamp(2.6rem,7cqw,5.5rem)]' : 'text-[clamp(2rem,5.5cqw,4.2rem)]', big && '!text-[clamp(3rem,9cqw,8rem)]')} style={heLine(c.names, true)} dir="auto">{c.names}</div>
        <AnimatePresence mode="wait">
          {p.done ? (
            <motion.div key="done" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-8 text-[clamp(2rem,6cqw,4rem)]" style={{ color: c.accent }}>{doneText(c.labels)}</motion.div>
          ) : (
            <motion.div key="count" className={cn('mt-8 flex justify-center', big ? 'gap-[4cqw]' : 'gap-[clamp(.8rem,3cqw,2.2rem)]')} dir={isRtl(c.labels) ? 'rtl' : 'ltr'}>
              {units.map((n, i) => (
                <div key={i} className="min-w-[2.6ch]">
                  <div className={cn('tabular-nums leading-none', big ? 'text-[clamp(3rem,11cqw,10rem)]' : 'text-[clamp(2.2rem,6.5cqw,4.6rem)]')} style={{ fontFamily: c.font === 'script' ? fontFamily('cormorant') : ff, fontVariantNumeric: 'tabular-nums' }}>{String(n).padStart(i === 0 ? 1 : 2, '0')}</div>
                  <div className="mt-2 text-[clamp(.65rem,1.3cqw,.9rem)] tracking-[0.15em] opacity-70" style={isRtl(c.labels) ? { fontFamily: he.text, letterSpacing: 0 } : undefined}>{isRtl(c.labels) ? LABELS[c.labels][i] : LABELS.en[i].toUpperCase()}</div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        {c.message && <div className="mx-auto mt-8 max-w-[30ch] text-[clamp(.95rem,2cqw,1.25rem)] italic opacity-85" style={heLine(c.message)} dir="auto">{c.message}</div>}
        <div className="mt-3 text-[clamp(.7rem,1.3cqw,.9rem)] opacity-60">{when}</div>
        {addressLine(c.address) && <div className="mx-auto mt-3 max-w-[34ch] whitespace-pre-line text-[clamp(.85rem,1.6cqw,1.1rem)] leading-snug [overflow-wrap:anywhere]" dir="auto">{c.address.trim()}</div>}
        {live && <Directions c={c} />}
        {qrUrl && <div className="mt-5 flex justify-center"><QrImage text={qrUrl} size={88} className="rounded-md bg-white p-1" /></div>}
      </div>
    </div>
  )
}

/** "Sunday, March 8, 2027 at 6:30 PM" in the event's own time zone, for link previews. */
export const whenText = (c: Cfg) => dateText(c, 'en')

/** Photo backgrounds, one group at a time, right under the countdown so the change is seen at once. */
function BackgroundPicker({ value, onPick }: { value: string; onPick: (b: Background) => void }) {
  const group = findBackground(value)?.category as BackgroundGroup | undefined
  const [tab, setTab] = useState<BackgroundGroup>(group ?? 'wedding')
  useEffect(() => { if (group) setTab(group) }, [group])
  return (
    <Group title="Background">
      <Seg label="Background category" value={tab} onChange={setTab} options={BACKGROUND_GROUPS.map(([k, l]) => [k, l])} />
      <div className="grid grid-cols-2 gap-3">
        {BACKGROUNDS.filter((b) => b.category === tab).map((b) => (
          <button key={b.id} type="button" aria-pressed={value === b.id} onClick={() => onPick(b)} className="group grid gap-1.5 rounded-xl text-left text-[13px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fg)]">
            <span className={cn('relative block aspect-video overflow-hidden rounded-xl transition-shadow', value === b.id ? 'ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--bg)]' : 'ring-1 ring-[var(--line)]')} style={{ background: b.fallback }}>
              <img src={b.thumb} alt="" width={400} height={225} loading="lazy" className="h-full w-full object-cover" />
              {value === b.id && <span aria-hidden className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black text-xs text-white">✓</span>}
            </span>
            <span className={value === b.id ? 'font-medium text-[var(--fg)]' : 'muted'}>{b.name}</span>
          </button>
        ))}
      </div>
    </Group>
  )
}

function MapLinkField({ label, app, value, onChange }: { label: string; app: 'waze' | 'google'; value: string; onChange: (v: string) => void }) {
  const wrong = !!value.trim() && !findMapLink(app, value)
  return (
    <div className="grid gap-1.5">
      <L label={label}><input className="input" inputMode="url" value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => { const u = findMapLink(app, value); if (u && u !== value) onChange(u) }} maxLength={600} autoComplete="off" aria-invalid={wrong} aria-describedby={wrong ? `${app}-err` : undefined} placeholder={app === 'waze' ? 'https://waze.com/ul/…' : 'https://maps.app.goo.gl/…'} /></L>
      {wrong && <p id={`${app}-err`} role="alert" className="text-xs text-red-500">That isn’t a {app === 'waze' ? 'Waze' : 'Google Maps'} link. In the app, tap Share and copy the link.</p>}
    </div>
  )
}

export default function Countdown() {
  const { state: c, set, patch, reset, fromLink } = useToolState<Cfg>('countdown', DEFAULTS, { fromHash: true, upgrade })
  const [viewer, setViewer] = useState(fromLink)
  const now = useNow()
  const fs = useFullscreen<HTMLDivElement>()
  // The pictures are wide, so full screen turns a phone sideways where the browser allows it
  useEffect(() => {
    if (!fs.on || !findBackground(c.photo)) return
    const o = screen.orientation as ScreenOrientation & { lock?: (k: string) => Promise<void> }
    o?.lock?.('landscape').catch(() => {})
    return () => { try { o?.unlock?.() } catch { /* not locked */ } }
  }, [fs.on])
  const card = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const templates = useToolTemplates<Cfg>('countdown')
  const photo = findBackground(c.photo)
  const setEvent = (k: EventKey) => patch({ event: k, title: EVENTS[k].title, hebrew: EVENTS[k].he && isRtl(c.labels) ? EVENTS[k].he : c.hebrew, ...(photo && !c.picked ? photoLook(backgroundFor(k), c.font) : {}) })
  // A template made for the color styles shows its own colors, not a photo behind them
  const applyTemplate = (t: Partial<Cfg>) => patch({ ...(('theme' in t || 'bg' in t) && !t.photo ? { photo: '', picked: true, ...(t.theme && t.theme in COUNTDOWN_THEMES ? pick(t.theme) : {}) } : {}), ...t })
  const link = useMemo(() => shareUrl('/tools/countdown', c), [c])

  const stage = (
    <div ref={fs.ref} className={cn(fs.on && 'fixed inset-0 z-[150] h-[100dvh] w-screen')} style={fs.on ? { background: c.bg } : undefined}>
      <CountdownCard c={c} now={now} big={fs.on} live />
      {fs.on && <button className="no-print fixed right-4 top-4 z-10 rounded-full bg-black/30 px-4 py-2 text-sm text-white backdrop-blur" onClick={fs.toggle}>Exit full screen</button>}
    </div>
  )

  if (viewer) return (
    <div className="grid gap-5">
      {stage}
      <div className="flex flex-wrap justify-center gap-2">
        <FullscreenButton onClick={fs.toggle} />
        <button className="btn btn-primary btn-sm" onClick={() => setViewer(false)}>Edit a copy</button>
        <Link to="/tools/countdown" onClick={() => { reset(); setViewer(false) }} className="btn btn-ghost btn-sm">Make your own countdown</Link>
      </div>
    </div>
  )

  return (
    <ToolLayout
      actions={<>
        <ShareLink path="/tools/countdown" data={c} title={[c.names, c.title].filter(Boolean).join(' · ') || 'Countdown'} description={[whenText(c), addressLine(c.address) || 'Live countdown'].join(' · ')} preview={<CountdownCard c={c} now={Date.now()} big />} />
        <FullscreenButton onClick={fs.toggle} />
        <ExportButtons busy={busy} onPng={() => run(async () => { await exportNodePng(card.current!, `countdown-${c.date}.png`, 2) })} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <BackgroundPicker value={c.photo} onPick={(b) => patch({ ...photoLook(b, c.font), picked: true })} />
        <Group title="Hebrew and Yiddish lettering">
          <div className="grid grid-cols-2 gap-2">
            {HEBREW_FONTS.map((f) => (
              <button key={f.id} type="button" aria-pressed={c.heFont === f.id} onClick={() => set('heFont', f.id)} className={cn('grid min-h-[4.25rem] place-items-center rounded-xl px-2 py-2 ring-1 transition', c.heFont === f.id ? 'ring-2 ring-[var(--fg)]' : 'ring-[var(--line)]')}>
                <span aria-hidden dir="rtl" className="leading-tight text-[var(--fg)]" style={{ fontFamily: f.show, fontSize: `${1.45 * f.size}rem` }}>מזל טוב</span>
                <span className="text-xs muted">{f.label}</span>
              </button>
            ))}
          </div>
        </Group>
        <TemplatePicker templates={templates} onPick={applyTemplate} />
        <Group title="Event">
          <L label="Type"><select className="input" value={c.event} onChange={(e) => setEvent(e.target.value as EventKey)}>{Object.entries(EVENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></L>
          <L label="Heading"><input className="input" value={c.title} onChange={(e) => set('title', e.target.value)} maxLength={60} /></L>
          <L label="Names"><input className="input" value={c.names} onChange={(e) => set('names', e.target.value)} maxLength={80} dir="auto" /></L>
          <L label="Hebrew line (optional)"><input className="input he text-right" dir="rtl" value={c.hebrew} onChange={(e) => set('hebrew', e.target.value)} maxLength={80} /></L>
          <L label="Message"><input className="input" value={c.message} onChange={(e) => set('message', e.target.value)} maxLength={120} dir="auto" /></L>
        </Group>
        <Group title="When">
          <div className="grid grid-cols-2 gap-3">
            <L label="Date"><input type="date" className="input" value={c.date} onChange={(e) => set('date', e.target.value)} /></L>
            <L label="Time"><input type="time" className="input" value={c.time} onChange={(e) => set('time', e.target.value)} /></L>
          </div>
          <L label="Time zone"><select className="input" value={c.tz} onChange={(e) => set('tz', e.target.value)}>{TIMEZONES.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select></L>
        </Group>
        <Group title="Where">
          <L label="Address (optional)"><textarea className="input" rows={2} value={c.address} onChange={(e) => set('address', e.target.value)} maxLength={160} dir="auto" autoComplete="off" placeholder={'Hall name\n123 Main St, Lakewood, NJ'} /></L>
          <p className="text-xs muted">Guests get Waze and Google Maps buttons for this address. If the map opens the wrong spot, paste the exact link here.</p>
          <MapLinkField label="Waze link (optional)" app="waze" value={c.waze} onChange={(v) => set('waze', v)} />
          <MapLinkField label="Google Maps link (optional)" app="google" value={c.maps} onChange={(v) => set('maps', v)} />
        </Group>
        <Group title="Look">
          <p className="text-xs muted">Or use a plain color style instead of a photo.</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(COUNTDOWN_THEMES) as ThemeKey[]).map((k) => {
              const t = COUNTDOWN_THEMES[k]
              return <button key={k} type="button" onClick={() => patch({ theme: k, ...pick(k), photo: '', picked: true })} aria-pressed={!photo && c.theme === k} className={cn('rounded-xl p-2 text-left text-[11px] ring-1 transition', !photo && c.theme === k ? 'ring-2 ring-[var(--fg)]' : 'ring-[var(--line)]')} style={{ background: t.bg, color: t.fg }}><span className="block h-1.5 w-6 rounded" style={{ background: t.accent }} /><span className="mt-2 block">{t.label}</span></button>
            })}
          </div>
          <div className={cn('grid gap-2', photo ? 'grid-cols-2' : 'grid-cols-3')}>
            {!photo && <L label="Background"><input type="color" className="input" value={c.bg} onChange={(e) => set('bg', e.target.value)} /></L>}
            <L label="Text"><input type="color" className="input" value={c.fg} onChange={(e) => patch({ fg: e.target.value, picked: true })} /></L>
            <L label="Accent"><input type="color" className="input" value={c.accent} onChange={(e) => patch({ accent: e.target.value, picked: true })} /></L>
          </div>
          <L label="English font"><select className="input" value={c.font} onChange={(e) => set('font', e.target.value)}>{FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></L>
          <L label="Countdown language"><select className="input" value={c.labels} onChange={(e) => set('labels', e.target.value as Cfg['labels'])}><option value="en">English</option><option value="he">עברית (Hebrew)</option><option value="yi">אידיש (Yiddish)</option></select></L>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.showSeconds} onChange={(e) => set('showSeconds', e.target.checked)} />Show seconds</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.showQr} onChange={(e) => set('showQr', e.target.checked)} />Add QR code to downloaded image</label>
        </Group>
        <CopySettings data={c} />
      </>}
    >
      {stage}
      <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden>
        <div ref={card} style={{ width: 1080, background: c.bg }}><CountdownCard c={c} now={now} qrUrl={c.showQr ? link : undefined} /></div>
      </div>
    </ToolLayout>
  )
}
