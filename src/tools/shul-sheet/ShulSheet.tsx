import { gematriya } from '@hebcal/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { IconArrow, IconClose, IconPlus } from '@/components/Icons'
import { Group, L, ResetButton, Seg, ShareLink, ToolLayout, useBusy, useToolState } from '../kit'
import { CITIES } from '../cities'
import { Art, FitBox, PAPER, PageView, PrintTip, ThemePicker, homePaper, px, savePdf, savePicture, type Paper } from '../print/sheet'
import { themeFor, type Theme, type ThemeId } from '../print/art'
import { BASES, addDays, clock, rowMinutes, shabbosOf, upcomingShabbos, weekOf, type Base, type Lang, type Place, type Row, type Section, type Two } from './week'

interface Cfg {
  theme: ThemeId; paper: Paper; lang: 'both' | Lang; h24: boolean
  en: string; he: string; address: string; place: Place
  /** Empty = the coming Shabbos, so the sheet moves on by itself. */
  week: string
  rows: Row[]; kiddush: string; news: string; newsFor: string
}
const row = (id: string, section: Section, en: string, he: string, at: Row['at'], add = 0, r5 = false, time = ''): Row => ({ id, section, en, he, at, add, r5, time })
const ROWS: Row[] = [
  row('a', 'friday', 'Mincha & Kabbalas Shabbos', 'מנחה וקבלת שבת', 'candles', 5, true),
  row('b', 'friday', 'Sunset', 'שקיעה', 'sunset'),
  row('c', 'day', 'Shacharis', 'שחרית', 'fixed', 0, false, '09:00'),
  row('d', 'day', 'Latest Shema (Magen Avraham)', 'סוף זמן ק״ש מג״א', 'shmaMGA'),
  row('e', 'day', 'Latest Shema (Gra)', 'סוף זמן ק״ש גר״א', 'shmaGRA'),
  row('f', 'day', 'Mincha', 'מנחה', 'sunset', -30, true),
  row('g', 'motzei', 'Maariv', 'מעריב', 'ends'),
  row('h', 'motzei', 'Rabbeinu Tam', 'רבינו תם', 'rt'),
  row('i', 'week', 'Shacharis', 'שחרית', 'fixed', 0, false, '06:45'),
  row('j', 'week', 'Mincha & Maariv', 'מנחה ומעריב', 'sunset', -10, true),
]
const NYC = CITIES.find((c) => c.name === 'Brooklyn, NY')!
const DEFAULTS: Cfg = {
  theme: 'jerusalem', paper: homePaper(), lang: 'both', h24: false,
  en: 'Your Shul', he: 'בית הכנסת', address: '', place: { city: NYC.name, lat: NYC.lat, lon: NYC.lon, tz: NYC.tz, il: false, candle: 18, ends: 'deg8.5' },
  week: '', rows: ROWS, kiddush: '', news: '', newsFor: '',
}
const SECTIONS: [Section, Two][] = [['friday', { en: 'Friday night', he: 'ליל שבת' }], ['day', { en: 'Shabbos day', he: 'יום השבת' }], ['motzei', { en: 'Motzei Shabbos', he: 'מוצאי שבת' }], ['week', { en: 'Sunday to Thursday', he: 'ימי החול' }]]
const HEB = /[֐-׿]/

function Sheet({ c, th, iso, w, h }: { c: Cfg; th: Theme; iso: string; w: number; h: number }) {
  const wk = useMemo(() => weekOf(iso, c.place), [iso, c.place])
  const t = (r: Pick<Row, 'at' | 'time' | 'add' | 'r5' | 'section'>) => clock(rowMinutes(r, iso, c.place), c.h24)
  const both = c.lang === 'both', one: Lang = c.lang === 'he' ? 'he' : 'en', other = (l: Lang) => both || one === l
  const band = Math.round(h * .355), pad = 58, bodyTop = band + 96, inner = w - pad * 2, foot = 34
  const read = th.id === 'jerusalem' ? '"Cormorant Garamond", "Frank Ruhl Libre Variable", serif' : th.en // Cinzel is all capitals: lovely in titles, slow to read in lists
  const readHe = th.id === 'marble' || th.id === 'emerald' ? '"Frank Ruhl Libre Variable", serif' : th.he
  const omer = (n: number) => ({ en: `Omer: Friday night count ${n}`, he: `ליל שבת: ${gematriya(n)} בעומר` })
  const notes = [...wk.notes, ...(wk.omer ? [omer(wk.omer)] : [])]
  const big = (label: Two, at: Base, section: Section) => (
    <div style={{ flex: 1, textAlign: 'center', padding: '0 14px' }}>
      <div style={{ fontFamily: th.en, fontSize: 60, lineHeight: 1, color: th.tint, fontVariantNumeric: 'lining-nums tabular-nums', letterSpacing: '-.01em' }}>{t({ at, section, add: 0, r5: false, time: '' }) || '–'}</div>
      <div style={{ marginTop: 9, display: 'flex', justifyContent: 'center', gap: 12, alignItems: 'baseline', fontSize: 17, color: th.text }}>
        {other('en') && <span style={{ fontFamily: th.en }}>{label.en}</span>}{other('he') && <span dir="rtl" style={{ fontFamily: readHe }}>{label.he}</span>}
      </div>
    </div>
  )
  const heading = (l: Two) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.8em', color: th.tint, margin: '0 0 .35em' }}>
      {other('en') && <span style={{ fontFamily: th.en, fontSize: '1.28em', whiteSpace: 'nowrap' }}>{l.en}</span>}
      <span style={{ flex: 1, height: 1, background: 'currentColor', opacity: .45 }} />
      {other('he') && <span dir="rtl" style={{ fontFamily: readHe, fontSize: '1.34em', whiteSpace: 'nowrap' }}>{l.he}</span>}
    </div>
  )
  const dots = <span style={{ flex: 1, minWidth: '1em', borderBottom: `1.5px dotted ${th.text}40`, transform: 'translateY(-.28em)' }} />
  const line = (r: Row) => {
    const time = <b style={{ fontFamily: read, fontWeight: 700, fontSize: '1.2em', lineHeight: 1, textAlign: both ? 'center' : one === 'he' ? 'left' : 'right', fontVariantNumeric: 'lining-nums tabular-nums' }}>{t(r) || '–'}</b>
    const en = <span dir="auto" style={{ fontFamily: read, fontSize: '1.06em' }}>{both ? r.en : r.en || r.he}</span>, he = <span dir="rtl" style={{ fontFamily: readHe, fontSize: '1.06em' }}>{both ? r.he : r.he || r.en}</span>, half = { display: 'flex', alignItems: 'baseline', gap: '.6em', minWidth: 0 }
    return both
      ? <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 4.2em minmax(0,1fr)', alignItems: 'baseline', lineHeight: 1.6 }}><span style={half}>{en}{dots}</span>{time}<span style={half}>{dots}{he}</span></div>
      : <div key={r.id} dir={one === 'he' ? 'rtl' : 'ltr'} style={{ ...half, minWidth: undefined, whiteSpace: 'nowrap', lineHeight: 1.7 }}>{one === 'he' ? he : en}{dots}{time}</div>
  }
  const sections = SECTIONS.map(([id, l]) => ({ id, l, rows: c.rows.filter((r) => r.section === id && (r.en || r.he)) })).filter((s) => s.rows.length)
  const news = c.news.split('\n').map((x) => x.trim()).filter(Boolean)
  const kh = h - bodyTop - foot
  return (
    <div style={{ position: 'absolute', inset: 0, background: th.paper, color: th.text }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: band, overflow: 'hidden' }}>
        <Art id={th.id} w={w} h={band} piece="shabbos-sheet" />
        <div style={{ position: 'absolute', inset: 0, paddingBottom: 46, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: th.ink }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, color: th.gold, fontSize: 24, lineHeight: 1.2 }}>
            {other('en') && c.en && <span dir="auto" style={{ fontFamily: th.en }}>{c.en}</span>}{both && c.en && c.he && <span style={{ width: 5, height: 5, borderRadius: 9, background: th.gold, alignSelf: 'center' }} />}{other('he') && c.he && <span dir="rtl" style={{ fontFamily: th.he }}>{c.he}</span>}
          </div>
          {other('he') && <div dir="rtl" style={{ fontFamily: th.he, fontSize: Math.min(94, (w - 220) / (wk.title.he.length * .44)), lineHeight: 1.14, marginTop: 14 }}>{wk.title.he}</div>}
          {other('en') && <div style={{ fontFamily: th.en, fontSize: Math.min(both ? 42 : 76, (w - 220) / (wk.title.en.length * .5)), lineHeight: 1.15, marginTop: both ? 4 : 14 }}>{wk.title.en}</div>}
          <div style={{ display: 'flex', gap: 14, alignItems: 'baseline', marginTop: 14, fontSize: 17, opacity: .92 }}>
            {other('en') && <span style={{ fontFamily: th.en }}>{both ? wk.civil.en : `${wk.date.en}, ${wk.civil.en}`}</span>}{other('he') && <span dir="rtl" style={{ fontFamily: th.he }}>{wk.date.he}</span>}
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: pad, top: band - 58, width: inner, boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: '20px 10px 17px', borderRadius: 16, background: th.paper, boxShadow: `0 0 0 1px ${th.gold}66, 0 18px 40px -22px ${th.text}88` }}>
        {big({ en: 'Candle lighting', he: 'הדלקת נרות' }, 'candles', 'friday')}
        <span style={{ width: 1, height: 74, background: th.gold, opacity: .55 }} />
        {big({ en: 'Shabbos ends', he: 'צאת השבת' }, 'ends', 'motzei')}
      </div>
      <div style={{ position: 'absolute', left: pad, top: bodyTop }}>
        <FitBox w={inner} h={kh} max={21} min={8} k={JSON.stringify([c, iso])}>
          <div style={{ minHeight: kh, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: '.9em' }}>
            <div style={both ? { display: 'grid', gap: '1em' } : { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5em 2.6em', direction: one === 'he' ? 'rtl' : 'ltr' }}>
              {sections.map((s) => <section key={s.id}>{heading(s.l)}{s.rows.map(line)}</section>)}
            </div>
            {notes.length > 0 && (
              <div style={{ display: 'grid', gap: '.2em', fontSize: '.86em', lineHeight: 1.45, textAlign: 'center' }}>
                {notes.map((n, i) => both ? <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '1.5em' }}><span style={{ fontFamily: read, textAlign: 'left' }}>{n.en}</span><span dir="rtl" style={{ fontFamily: readHe, textAlign: 'right', fontSize: '1.05em' }}>{n.he}</span></div> : <div key={i} dir="auto" style={{ fontFamily: one === 'he' ? readHe : read }}>{n[one]}</div>)}
              </div>
            )}
            {(c.kiddush || news.length > 0) && (
              <div style={{ borderRadius: '.8em', background: `${th.gold}1f`, padding: '.8em 1.2em', textAlign: 'center', lineHeight: 1.5 }}>
                {c.kiddush && <div dir="auto" style={{ fontFamily: HEB.test(c.kiddush) ? readHe : read, fontSize: '1.16em', color: th.tint }}>{c.kiddush}</div>}
                {news.map((x, i) => <div key={i} dir="auto" style={{ fontFamily: HEB.test(x) ? readHe : read }}>{x}</div>)}
              </div>
            )}
          </div>
        </FitBox>
      </div>
      <div style={{ position: 'absolute', left: pad, right: pad, bottom: 13, display: 'flex', justifyContent: 'space-between', fontSize: 9.5, opacity: .7, fontFamily: 'Inter Variable, sans-serif' }}>
        <span dir="auto">{c.address || `Times for ${c.place.city.split(',')[0]}`}</span><span>Made free at shloimyeisenbach.com</span>
      </div>
    </div>
  )
}

export default function ShulSheet() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('shul-sheet', DEFAULTS, { fromHash: true })
  const th = themeFor(c.theme, 'shabbos-sheet'), P = PAPER[c.paper], W = px(P.w), H = px(P.h)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  const iso = c.week ? shabbosOf(c.week) : upcomingShabbos(now, c.place.tz), wk = useMemo(() => weekOf(iso, c.place), [iso, c.place])
  const page = useRef<HTMLDivElement>(null), { busy, run } = useBusy(), [geo, setGeo] = useState('')
  const name = `${c.en || c.he} ${wk.title.en} ${iso}`
  const place = (p: Partial<Place>) => set('place', { ...c.place, ...p })
  const edit = (id: string, p: Partial<Row>) => set('rows', c.rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const news = (p: Partial<Cfg>) => patch({ ...p, newsFor: iso })
  const old = Boolean((c.kiddush || c.news) && c.newsFor && c.newsFor !== iso)
  const known = CITIES.some((x) => x.name === c.place.city)
  const locate = () => {
    setGeo('')
    navigator.geolocation?.getCurrentPosition((p) => { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; place({ city: 'My location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), tz, il: tz === 'Asia/Jerusalem' }) }, () => setGeo('Location wasn’t allowed. Pick the nearest city.'), { timeout: 10000 })
  }
  return (
    <ToolLayout
      wideControls
      actions={<>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => savePdf([page.current], name))}>{busy ? 'Preparing…' : 'Download PDF to print'}</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => savePicture(page.current, name))}>Picture for WhatsApp</button>
        <ShareLink path="/tools/shul-sheet" data={{ ...c, week: '' }} title={`${c.en || c.he}: Shabbos times`} label="Weekly link" preview={<div style={{ position: 'relative', width: 1200, height: 630, overflow: 'hidden' }}><div style={{ position: 'absolute', transform: `scale(${1200 / W})`, transformOrigin: '0 0', width: W, height: H }}><Sheet c={c} th={th} iso={iso} w={W} h={H} /></div></div>} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <Group title="Design"><ThemePicker piece="shabbos-sheet" value={th.id} onChange={(v) => set('theme', v)} /></Group>
        <Group title="Your shul">
          <L label="Name in English"><input className="input" value={c.en} onChange={(e) => set('en', e.target.value)} /></L>
          <L label="Name in Hebrew"><input className="input he text-right" dir="rtl" value={c.he} onChange={(e) => set('he', e.target.value)} /></L>
          <L label="Address (optional)"><input className="input" dir="auto" value={c.address} onChange={(e) => set('address', e.target.value)} /></L>
          <Seg label="Language" value={c.lang} onChange={(v) => set('lang', v)} options={[['both', 'Both'], ['en', 'English'], ['he', 'עברית']]} />
        </Group>
        <Group title="Where and how">
          <L label="City"><select className="input" value={known ? c.place.city : ''} onChange={(e) => { const x = CITIES.find((y) => y.name === e.target.value); if (x) place({ city: x.name, lat: x.lat, lon: x.lon, tz: x.tz, il: !!x.il, candle: x.mins ?? 18 }) }}>{!known && <option value="">{c.place.city}</option>}{CITIES.map((x) => <option key={x.name}>{x.name}</option>)}</select></L>
          <button type="button" className="btn btn-ghost btn-sm justify-self-start" onClick={locate}>Use my location</button>
          {geo && <p role="status" className="text-[15px] muted">{geo}</p>}
          <div className="grid grid-cols-2 gap-3">
            <L label="Candles before sunset"><input type="number" className="input" min={0} max={60} value={c.place.candle} onChange={(e) => place({ candle: Math.max(0, Math.min(90, Number(e.target.value) || 0)) })} /></L>
            <L label="Shabbos ends"><select className="input" value={c.place.ends} onChange={(e) => place({ ends: e.target.value as Place['ends'] })}><option value="deg8.5">Nightfall (8.5°)</option><option value="m42">42 min after</option><option value="m50">50 min after</option><option value="m60">60 min after</option><option value="m72">72 min after</option></select></L>
          </div>
        </Group>
        <Group title="Times">
          {SECTIONS.map(([sec, l]) => (
            <div key={sec} className="grid gap-2.5">
              <div className="mt-1 flex items-center justify-between text-[15px] font-[600]">{l.en}<button type="button" className="btn-icon" aria-label={`Add a time to ${l.en}`} onClick={() => set('rows', [...c.rows, row(Math.random().toString(36).slice(2, 8), sec, 'New time', '', 'fixed', 0, false, '20:00')])}><IconPlus width={18} /></button></div>
              {c.rows.filter((r) => r.section === sec).map((r) => (
                <details key={r.id} className="rounded-2xl bg-[var(--surface-2)] px-3.5">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px]"><span dir="auto" className="min-w-0 truncate">{r.en || r.he || 'No name'}</span><b className="shrink-0 font-[620] tabular-nums">{clock(rowMinutes(r, iso, c.place), c.h24) || '–'}</b></summary>
                  <div className="grid gap-3 pb-4 pt-1">
                    <div className="grid grid-cols-2 gap-2"><input className="input" aria-label="Name in English" value={r.en} placeholder="English" onChange={(e) => edit(r.id, { en: e.target.value })} /><input className="input he text-right" dir="rtl" aria-label="Name in Hebrew" value={r.he} placeholder="עברית" onChange={(e) => edit(r.id, { he: e.target.value })} /></div>
                    <select className="input" aria-label="How the time is set" value={r.at} onChange={(e) => edit(r.id, { at: e.target.value as Row['at'], time: r.time || '20:00' })}><option value="fixed">Always the same time</option>{(Object.keys(BASES) as Base[]).map((b) => <option key={b} value={b}>By {BASES[b][0]}</option>)}</select>
                    {r.at === 'fixed' ? <input type="time" className="input" aria-label="Time" value={r.time} onChange={(e) => edit(r.id, { time: e.target.value })} /> : <>
                      <L label="Minutes after (use minus for before)"><input type="number" className="input" value={r.add} onChange={(e) => edit(r.id, { add: Math.max(-600, Math.min(600, Number(e.target.value) || 0)) })} /></L>
                      <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={r.r5} onChange={(e) => edit(r.id, { r5: e.target.checked })} />Round to 5 minutes</label>
                    </>}
                    <button type="button" className="btn btn-ghost btn-sm justify-self-start" onClick={() => set('rows', c.rows.filter((x) => x.id !== r.id))}><IconClose width={15} />Remove</button>
                  </div>
                </details>
              ))}
            </div>
          ))}
        </Group>
        <Group title="This week">
          <L label="Kiddush"><input className="input" dir="auto" value={c.kiddush} placeholder="Kiddush sponsored by…" onChange={(e) => news({ kiddush: e.target.value })} /></L>
          <L label="Announcements, one on each line"><textarea className="input" dir="auto" rows={4} value={c.news} placeholder="Mazel tov to…" onChange={(e) => news({ news: e.target.value })} /></L>
        </Group>
        <Group title="Page">
          <Seg label="Paper" value={c.paper} onChange={(v) => set('paper', v)} options={[['letter', PAPER.letter.label], ['a4', PAPER.a4.label]]} />
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c.h24} onChange={(e) => set('h24', e.target.checked)} />24-hour clock</label>
        </Group>
      </>}
    >
      <div className="no-print mb-5 flex items-center justify-center gap-3">
        <button className="btn-icon" aria-label="The week before" onClick={() => set('week', addDays(iso, -7))}><IconArrow className="rotate-180" /></button>
        <div className="min-w-[12rem] text-center"><div className="text-[18px] font-[620]">{wk.title.en}</div>{c.week ? <button className="min-h-8 text-[15px] underline underline-offset-4 muted" onClick={() => set('week', '')}>Back to this week</button> : <div className="text-[15px] muted">{wk.civil.en}</div>}</div>
        <button className="btn-icon" aria-label="The week after" onClick={() => set('week', addDays(iso, 7))}><IconArrow /></button>
      </div>
      {old && <p role="status" className="mx-auto mb-5 flex max-w-xl flex-wrap items-center justify-center gap-3 rounded-2xl bg-[var(--surface-2)] p-3 text-center text-[15px]">The kiddush and announcements are from another week.<button className="btn btn-primary btn-sm" onClick={() => patch({ kiddush: '', news: '', newsFor: '' })}>Clear them</button><button className="btn btn-ghost btn-sm" onClick={() => set('newsFor', iso)}>Keep them</button></p>}
      {wk.yomTov && <p role="status" className="mx-auto mb-5 max-w-xl rounded-2xl bg-[var(--surface-2)] p-3 text-center text-[15px]">There is a Yom Tov or a fast right around this Shabbos. Check the times and add what’s different.</p>}
      <PageView w={W} h={H} pageRef={page} className="mx-auto max-w-[760px]"><Sheet c={c} th={th} iso={iso} w={W} h={H} /></PageView>
      <PrintTip>The parsha and the times change by themselves every week. Save the sheet to your account, or keep the weekly link, and next week it opens ready to print.</PrintTip>
      <PrintTip>Times are worked out from the sun at your location, at sea level. Follow your rabbi and your local calendar.</PrintTip>
    </ToolLayout>
  )
}
