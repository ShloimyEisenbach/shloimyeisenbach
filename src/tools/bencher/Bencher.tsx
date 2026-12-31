import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ExportButtons, Group, L, ResetButton, Seg, ShareLink, ToolLayout, useBusy, useToolState } from '../kit'
import { hebrewDate } from '../hebrew'
import { Art, PAPER, PageView, PrintTip, ThemePicker, Words, homePaper, px, savePdf, savePicture, type Paper } from '../print/sheet'
import { artUrl, themeFor, type Theme, type ThemeId } from '../print/art'
import data from './text.json'

type Nusach = 'ashkenaz' | 'sefard'
interface Block { id: string; label?: string; when?: string; small?: number; a?: string; s?: string }
interface Cfg {
  theme: ThemeId; nusach: Nusach; paper: Paper; occasion: string
  he: string; en: string; heLine: string; enLine: string; date: string; afterSunset: boolean; place: string
  sheva: boolean; nissim: boolean; weekday: boolean; initials: string
}

/** What it says above the names, in Hebrew and in English. */
const OCCASIONS: Record<string, [string, string, string]> = {
  wedding: ['Wedding', 'לזכרון שמחת נישואי', 'In celebration of the wedding of'],
  sheva: ['Sheva Brachos', 'לזכרון שמחת שבע ברכות של', 'In honor of the sheva brachos of'],
  vort: ['Vort', 'לזכרון שמחת אירוסי', 'In honor of the engagement of'],
  bar: ['Bar Mitzvah', 'לזכרון שמחת הבר מצוה של', 'In honor of the bar mitzvah of'],
  bris: ['Bris', 'לזכרון שמחת הברית של', 'In honor of the bris of'],
  kiddush: ['Kiddush', 'לזכרון שמחת הקידוש להולדת', 'In honor of the birth of'],
  other: ['Another simcha', 'לזכרון השמחה של', 'In honor of'],
}
/** The design that goes with each occasion. */
const DESIGN: Record<string, ThemeId> = { wedding: 'wedding-navy', sheva: 'sheva-brachos', vort: 'vort', bar: 'bar-mitzvah', bris: 'bris', kiddush: 'baby-girl', other: 'wedding-marble' }
/** Flowers and fabric meet at the fold as one arch. Pictures of things would join into odd shapes there, so those repeat instead. */
const MIRROR = new Set(['wedding-roses', 'wedding-marble', 'wedding-navy', 'bas-mitzvah', 'baby-girl', 'teal-silk', 'black-platinum'])
const soon = () => { const d = new Date(); d.setDate(d.getDate() + 63 - d.getDay()); return d.toISOString().slice(0, 10) }
const DEFAULTS: Cfg = {
  theme: 'wedding-navy', nusach: 'ashkenaz', paper: homePaper(), occasion: 'wedding',
  he: 'דוד ושרה', en: 'David & Sarah', heLine: OCCASIONS.wedding[1], enLine: OCCASIONS.wedding[2], date: soon(), afterSunset: false, place: '',
  sheva: true, nissim: false, weekday: true, initials: '',
}

/** "*word*" is the large opening word, "{words}" a small instruction. */
function marked(t: string, th: Theme): ReactNode[] {
  return t.split(/(\*[^*]+\*|\{[^}]+\})/).filter(Boolean).map((x, i) =>
    x[0] === '*' ? <b key={i} style={{ fontWeight: 700, color: th.tint, fontSize: '1.14em' }}>{x.slice(1, -1)}</b>
      : x[0] === '{' ? <span key={i} style={{ fontSize: '.74em', opacity: .7 }}>{x.slice(1, -1)} </span> : x)
}
const TEXT_FONT = '"Frank Ruhl Libre Variable", "David Libre", serif'

function Passage({ t, label, small, th, plain }: { t: string; label?: string; small?: boolean; th: Theme; plain?: boolean }) {
  return (
    <p style={{ margin: '0 0 .42em', fontSize: small ? '.9em' : undefined, textAlign: plain ? 'center' : 'justify', textAlignLast: plain ? 'center' : 'right', ...(small ? { paddingInlineStart: '.7em', borderInlineStart: `1.5px solid ${th.tint}55` } : {}) }}>
      {label && <span style={{ fontSize: '.72em', fontWeight: 600, color: th.tint, marginInlineEnd: '.45em' }}>{label}:</span>}
      {marked(t, th)}
    </p>
  )
}
const Heading = ({ children, th }: { children: ReactNode; th: Theme }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '.7em', margin: '0 0 .5em', breakAfter: 'avoid', color: th.tint }}>
    <span style={{ flex: 1, height: 1, background: 'currentColor', opacity: .5 }} /><span style={{ fontFamily: th.he, fontSize: '1.5em', lineHeight: 1.1 }}>{children}</span><span style={{ flex: 1, height: 1, background: 'currentColor', opacity: .5 }} />
  </div>
)

/** Fills columns of a fixed height with the largest type that still fits. */
function Fit({ w, h, cols, gap, max, min, children, k, onSize }: { w: number; h: number; cols: number; gap: number; max: number; min: number; children: ReactNode; k: string; onSize?: (pt: number, fits: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let live = true
    const run = () => {
      const el = ref.current
      if (!el || !live) return
      const fits = (s: number) => { el.style.fontSize = `${s}px`; return el.scrollWidth <= w + 2 && el.scrollHeight <= h + 2 }
      let lo = min, hi = max, ok = fits(max)
      if (ok) lo = max
      else { ok = fits(min); for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m } }
      lo = Math.floor(lo * 20) / 20; el.style.fontSize = `${lo}px`; onSize?.(lo * .75, ok)
    }
    run(); document.fonts?.ready.then(run); const t = setTimeout(run, 700)
    return () => { live = false; clearTimeout(t) }
  }, [w, h, cols, gap, max, min, k]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} dir="rtl" lang="he" style={{ width: w, height: h, columnCount: cols, columnGap: gap, columnFill: 'auto', fontFamily: TEXT_FONT, lineHeight: 1.36, overflow: 'hidden' }}>{children}</div>
}

/** Names big enough to enjoy, small enough to fit. */
const nameSize = (s: string, w: number, max: number) => { const long = Math.max(...s.split('\n').map((x) => x.length), 1); return Math.min(max, w / (long * .52)) }

function Cover({ c, th, w, h }: { c: Cfg; th: Theme; w: number; h: number }) {
  const d = hebrewDate(c.date, c.afterSunset), g = c.date ? new Date(c.date + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''
  const at = th.areas.bencher!, inner = at[2] * w
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden', color: th.ink, textAlign: 'center' }}>
      <Art id={th.id} piece="bencher" w={w} h={h} />
      <Words at={at} w={w} h={h}>
        <div dir="rtl" style={{ fontFamily: th.he, fontSize: 38, lineHeight: 1.05, color: th.gold }}>ברכת המזון</div>
        <div style={{ width: 46, height: 1.5, background: th.gold, margin: '20px 0 22px' }} />
        {c.heLine && c.he && <div dir="rtl" style={{ fontFamily: th.he, fontSize: 15.5, lineHeight: 1.35, opacity: .92 }}>{c.heLine}</div>}
        {c.he && <div dir="rtl" style={{ fontFamily: th.he, fontSize: nameSize(c.he, inner, 58), lineHeight: 1.12, whiteSpace: 'pre-line', margin: '6px 0 0' }}>{c.he}</div>}
        {c.enLine && c.en && <div style={{ fontFamily: th.en, fontSize: 14.5, lineHeight: 1.35, opacity: .92, marginTop: 24, maxWidth: inner * .92 }}>{c.enLine}</div>}
        {c.en && <div style={{ fontFamily: th.en, fontSize: nameSize(c.en, inner, 44), lineHeight: 1.1, whiteSpace: 'pre-line', marginTop: 5 }}>{c.en}</div>}
        <div style={{ marginTop: 24, fontSize: 14, lineHeight: 1.55 }}>
          {d.he && <div dir="rtl" style={{ fontFamily: th.he, fontSize: 16 }}>{d.he}</div>}
          {g && <div style={{ fontFamily: th.en }}>{g}</div>}
          {c.place && <div dir="auto" style={{ fontFamily: th.en }}>{c.place}</div>}
        </div>
      </Words>
    </div>
  )
}

export default function Bencher() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('bencher', DEFAULTS, { fromHash: true })
  const th = themeFor(c.theme, 'bencher'), P = PAPER[c.paper], W = px(P.h), H = px(P.w), pw = Math.floor(W / 3)
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const [size, setSize] = useState({ pt: 10, fits: true })
  const blocks = useMemo(() => (data.text as Block[]).filter((b) => !b.when || b.when === 'zimun' || b.when === 'shir' || b.when === 'head' || (b.when === 'nissim' && c.nissim) || (b.when === 'weekday' && c.weekday)), [c.nissim, c.weekday])
  const text = (b: Block) => (c.nusach === 'sefard' && b.s) || b.a || b.s || ''
  const PAD = 30, key = `${c.nusach}${c.nissim}${c.weekday}${c.paper}${c.theme}`
  const name = `Bencher ${c.en || c.he}`.replace(/\s+/g, ' ')
  const subject = data.source
  const lines = (nusach: Nusach) => nusach === 'sefard' ? 'נוסח ספרד' : 'נוסח אשכנז'

  return (
    <ToolLayout
      wideControls
      actions={<>
        <button className="btn btn-primary btn-sm" disabled={busy || !size.fits} onClick={() => run(() => savePdf([outer.current, inner.current], name, { dpi: 400, subject }))}>{busy ? 'Preparing…' : 'Download PDF to print'}</button>
        <ExportButtons busy={busy} onPng={() => run(() => savePicture(outer.current, name))} />
        <ShareLink path="/tools/bencher" data={c} title={`Bencher: ${c.en || c.he}`} label="Share" preview={<div style={{ width: 1200, height: 630, position: 'relative', background: th.base }}><img src={artUrl(th.id, 'invitation', true)} alt="" style={{ position: 'absolute', left: -60, top: -60, width: 1320, height: 750, maxWidth: 'none', objectFit: 'cover', filter: 'blur(24px)' }} /><div style={{ position: 'absolute', left: 465, top: -12, transform: 'scale(.8)', transformOrigin: '0 0', boxShadow: '0 30px 80px -20px rgb(0 0 0 / .6)' }}><Cover c={c} th={th} w={340} h={816} /></div></div>} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <Group title="Nusach"><Seg label="Nusach" value={c.nusach} onChange={(v) => set('nusach', v)} options={[['ashkenaz', 'Ashkenaz'], ['sefard', 'Sefard']]} /></Group>
        <Group title="Design"><ThemePicker piece="bencher" value={th.id} onChange={(v) => set('theme', v)} /></Group>
        <Group title="The simcha">
          <L label="Occasion"><select className="input" value={c.occasion} onChange={(e) => { const o = OCCASIONS[e.target.value]; patch({ occasion: e.target.value, heLine: o[1], enLine: o[2], sheva: ['wedding', 'sheva'].includes(e.target.value), ...(c.theme === DESIGN[c.occasion] ? { theme: DESIGN[e.target.value] } : {}) }) }}>{Object.entries(OCCASIONS).map(([k, o]) => <option key={k} value={k}>{o[0]}</option>)}</select></L>
          <L label="Names in Hebrew"><textarea className="input he text-right" dir="rtl" rows={2} value={c.he} onChange={(e) => set('he', e.target.value)} /></L>
          <L label="Names in English"><textarea className="input" rows={2} value={c.en} onChange={(e) => set('en', e.target.value)} /></L>
          <L label="Line above the Hebrew names"><input className="input he text-right" dir="rtl" value={c.heLine} onChange={(e) => set('heLine', e.target.value)} /></L>
          <L label="Line above the English names"><input className="input" value={c.enLine} onChange={(e) => set('enLine', e.target.value)} /></L>
          <L label="Date"><input type="date" className="input" value={c.date} onChange={(e) => set('date', e.target.value)} /></L>
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c.afterSunset} onChange={(e) => set('afterSunset', e.target.checked)} />After sunset (next Hebrew date)</label>
          <L label="Place (optional)"><input className="input" dir="auto" value={c.place} onChange={(e) => set('place', e.target.value)} /></L>
          <L label="Initials on the back (optional)"><input className="input" dir="auto" maxLength={6} value={c.initials} onChange={(e) => set('initials', e.target.value)} placeholder="D & S" /></L>
        </Group>
        <Group title="The bentching">
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c.sheva} onChange={(e) => set('sheva', e.target.checked)} />Sheva brachos</label>
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c.weekday} onChange={(e) => set('weekday', e.target.checked)} />Al Naharos Bavel (weekdays)</label>
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c.nissim} onChange={(e) => set('nissim', e.target.checked)} />Al Hanisim (Chanukah and Purim)</label>
          <L label="Paper"><Seg label="Paper" value={c.paper} onChange={(v) => set('paper', v)} options={[['letter', PAPER.letter.label], ['a4', PAPER.a4.label]]} /></L>
        </Group>
      </>}
    >
      <div className="grid gap-10">
        <PageView w={W} h={H} pageRef={outer} label="Outside: the cover is on the left">
          <div style={{ position: 'absolute', left: 0, top: 0 }}><Cover c={c} th={th} w={pw} h={H} /></div>
          {/* The back: quiet, so the cover stands out */}
          <div style={{ position: 'absolute', left: pw, top: 0, width: pw, height: H, transform: MIRROR.has(th.id) ? 'scaleX(-1)' : undefined }}><Art id={th.id} piece="bencher" w={pw} h={H} /></div>
          <div style={{ position: 'absolute', left: pw, top: 0, width: pw, height: H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: th.ink, textAlign: 'center' }}>
            {c.initials && <div dir="auto" style={{ fontFamily: th.en, fontSize: 54, lineHeight: 1, color: th.gold }}>{c.initials}</div>}
            <div style={{ position: 'absolute', bottom: 22, fontFamily: 'Inter Variable, sans-serif', fontSize: 7.5, letterSpacing: '.04em', opacity: .75, padding: '3px 8px', borderRadius: 4, background: `${th.base}cc` }}>Made free at shloimyeisenbach.com</div>
          </div>
          <div style={{ position: 'absolute', left: pw * 2, top: 0, width: W - pw * 2, height: H, background: th.paper, color: th.text, boxSizing: 'border-box', padding: PAD }}>
            {c.sheva ? (
              <Fit w={W - pw * 2 - PAD * 2} h={H - PAD * 2} cols={1} gap={0} max={17.5} min={9} k={`sheva${c.theme}${c.paper}`}>
                <Heading th={th}>זימון לשבע ברכות</Heading>
                {data.dvai.map((t, i) => <Passage key={i} t={t} th={th} label={['המזמן', '', 'המסובים', 'המזמן'][i]} />)}
                <div style={{ height: '.5em' }} /><Heading th={th}>שבע ברכות</Heading>
                {[...data.sheva.slice(1), data.sheva[0]].map((t, i) => <Passage key={i} t={t} th={th} />)}
              </Fit>
            ) : (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center' }}><div dir="rtl" style={{ fontFamily: th.he, color: th.tint, fontSize: 34, lineHeight: 1.3 }}>וְאָכַלְתָּ וְשָׂבָעְתָּ<br />וּבֵרַכְתָּ</div></div>
            )}
          </div>
        </PageView>
        <PageView w={W} h={H} pageRef={inner} label={`Inside: ${c.nusach === 'sefard' ? 'nusach Sefard' : 'nusach Ashkenaz'}, about ${size.pt.toFixed(1)} point type`}>
          <div style={{ position: 'absolute', inset: 0, background: th.paper, color: th.text }}>
            {[1, 2].map((i) => <span key={i} style={{ position: 'absolute', left: W / 3 * i, top: 40, bottom: 40, width: 1, background: `${th.tint}30` }} />)}
            <div style={{ position: 'absolute', left: PAD, top: PAD }}>
              <Fit w={W - PAD * 2} h={H - PAD * 2} cols={3} gap={PAD * 2} max={17} min={8.6} k={key} onSize={(pt, fits) => setSize((s) => (s.pt === pt && s.fits === fits ? s : { pt, fits }))}>
                {blocks.map((b, i) => (
                  <div key={b.id}>
                    {b.when === 'zimun' && blocks[i - 1]?.when !== 'zimun' && <Heading th={th}>סדר הזימון</Heading>}
                    {b.when === 'head' && <Heading th={th}>ברכת המזון</Heading>}
                    <Passage t={text(b)} label={b.label} small={!!b.small} th={th} />
                  </div>
                ))}
                <div dir="rtl" style={{ textAlign: 'center', fontSize: '.7em', opacity: .6 }}>{lines(c.nusach)}</div>
              </Fit>
            </div>
          </div>
        </PageView>
      </div>
      {!size.fits && <p role="alert" className="mt-4 text-center text-[var(--bad)]">The text doesn’t fit. Turn off one of the additions.</p>}
      <PrintTip>Print on both sides at 100% size (“Actual size”), landscape, and choose <b className="text-[var(--fg)]">flip on short edge</b>. With the inside facing you, fold the left side in first, then the right side over it.</PrintTip>
      <PrintTip>Please have someone who knows the text well read a printed copy before you print many. A bencher contains Hashem’s name, so treat test prints with respect. Text: The Metsudah Siddur (1981), from <a className="underline" href="https://www.sefaria.org" target="_blank" rel="noopener noreferrer">Sefaria</a>, shared under <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY</a>, with small layout changes.</PrintTip>
    </ToolLayout>
  )
}
