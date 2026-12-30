import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { Group, L, ResetButton, Seg, ToolLayout, useBusy, useToolState } from '../kit'
import { Art, PAPER, PageView, PrintTip, ThemePicker, homePaper, px, saveManyPdf, type Paper } from '../print/sheet'
import { themeFor, type Theme, type ThemeId } from '../print/art'
import { HEB, parseGuests, parseTables, tablesOf, twoLines, type Guest } from './names'

type Kind = 'tent' | 'flat' | 'table'
interface Cfg { theme: ThemeId; paper: Paper; kind: Kind; names: string; event: string; showTable: boolean; both: boolean; sort: boolean; word: 'both' | 'en' | 'he' | 'none'; tables: string; who: boolean }
const DEFAULTS: Cfg = {
  theme: 'emerald', paper: homePaper(), kind: 'tent',
  names: 'Moshe Klein, 1\nשרה גולדברג, 1\nMr. and Mrs. Avrohom Rosenberg, 2\nמשפחת פרידמן, 2\nRivky Stern, 3\nיוסף ומרים כהן, 3',
  event: '', showTable: true, both: true, sort: false, word: 'both', tables: '', who: false,
}
/** Finished sizes in inches: cards are business-card size, so ready-cut card sheets fit too. */
const KINDS: Record<Kind, { w: number; h: number; cols: number; rows: number; wide?: boolean }> = {
  tent: { w: 3.5, h: 4, cols: 2, rows: 2 }, flat: { w: 3.5, h: 2, cols: 2, rows: 5 }, table: { w: 5, h: 7, cols: 2, rows: 1, wide: true },
}
const center: CSSProperties = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }

function Name({ text, w, max, th, limit }: { text: string; w: number; max: number; th: Theme; limit?: number }) {
  const he = HEB.test(text), lines = twoLines(text, limit), long = Math.max(...lines.map((l) => l.length)), small = he && (th.id === 'marble' || th.id === 'emerald') ? 1.12 : 1
  return <div dir={he ? 'rtl' : 'ltr'} style={{ fontFamily: he ? th.he : th.en, fontSize: Math.min(max * (lines.length > 1 ? .8 : 1), w / (long * (th.id === 'jerusalem' && !he ? .66 : .5))) * small, lineHeight: 1.08, whiteSpace: 'nowrap' }}>{lines.map((l, i) => <div key={i}>{l}</div>)}</div>
}
const tableWord = (c: Cfg, t: string) => {
  const he = c.word === 'he' || (c.word !== 'en' && HEB.test(t))
  return he ? `שולחן ${t}` : `Table ${t}`
}

/** The face of one card. An empty guest leaves room to write a name by hand. */
function Face({ g, c, th, w, h }: { g?: Guest; c: Cfg; th: Theme; w: number; h: number }) {
  const he = g ? HEB.test(g.name) : false, label = g && c.showTable && g.table ? (he ? tableWord({ ...c, word: 'he' }, g.table) : tableWord(c, g.table)) : ''
  return (
    <div style={{ position: 'absolute', inset: 0, color: th.ink }}>
      <Art id={th.id} w={w} h={h} piece="place-card" />
      {g && <div data-ink="" style={{ ...center, padding: '0 30px' }}>
        {c.event && <div dir="auto" style={{ position: 'absolute', top: 17, left: 40, right: 40, fontFamily: HEB.test(c.event) ? th.he : th.en, fontSize: 11.5, color: th.gold }}>{c.event}</div>}
        <Name text={g.name} w={w - 74} max={37} th={th} />
        {g.second && <div style={{ marginTop: 3 }}><Name text={g.second} w={w - 74} max={27} th={th} limit={30} /></div>}
        {label && <div dir="auto" style={{ marginTop: 11, fontFamily: HEB.test(label) ? th.he : th.en, fontSize: 15, lineHeight: 1.1, color: th.gold }}>{label}</div>}
      </div>}
    </div>
  )
}
function Sign({ t, who, c, th, w, h }: { t?: string; who: Guest[]; c: Cfg; th: Theme; w: number; h: number }) {
  const num = t && t.length <= 3, list = c.who ? who : []
  return (
    <div style={{ position: 'absolute', inset: 0, color: th.ink }}>
      <Art id={th.id} w={w} h={h} piece="table-sign" />
      {t && <div data-ink="" style={{ ...center, padding: '0 40px' }}>
        {c.word !== 'none' && <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', fontSize: 27, lineHeight: 1.1, color: th.gold }}>{c.word !== 'he' && <span style={{ fontFamily: th.en }}>Table</span>}{c.word !== 'en' && <span dir="rtl" style={{ fontFamily: th.he, fontSize: 30 }}>שולחן</span>}</div>}
        <div dir="auto" style={{ fontFamily: HEB.test(t) ? th.he : th.en, fontSize: num ? (list.length ? 170 : 250) : Math.min(84, (w - 90) / (Math.max(...twoLines(t).map((x) => x.length)) * .5)), lineHeight: num ? 1.02 : 1.15, margin: num ? '0' : '16px 0', fontVariantNumeric: 'lining-nums', whiteSpace: 'nowrap' }}>{(num ? [t] : twoLines(t)).map((x, i) => <div key={i}>{x}</div>)}</div>
        {c.event && <div dir="auto" style={{ fontFamily: HEB.test(c.event) ? th.he : th.en, fontSize: 20, marginTop: 8, lineHeight: 1.2 }}>{c.event}</div>}
        {list.length > 0 && <div style={{ marginTop: 22, display: 'grid', gridTemplateColumns: list.length > 7 ? '1fr 1fr' : '1fr', gap: '3px 26px', fontSize: Math.min(17, 300 / Math.ceil(list.length / (list.length > 7 ? 2 : 1)) * .62), lineHeight: 1.35 }}>{list.slice(0, 40).map((g, i) => <div key={i} dir="auto" style={{ fontFamily: HEB.test(g.name) ? th.he : th.en }}>{g.name}</div>)}</div>}
      </div>}
    </div>
  )
}

export default function PlaceCards() {
  const { state: c, set, reset } = useToolState<Cfg>('place-cards', DEFAULTS)
  const piece = c.kind === 'table' ? 'table-sign' : 'place-card'
  const th = themeFor(c.theme, piece), K = KINDS[c.kind], P = PAPER[c.paper], W = px(K.wide ? P.h : P.w), H = px(K.wide ? P.w : P.h)
  const guests = useMemo(() => { const g = parseGuests(c.names).slice(0, 1000); return c.sort ? g.sort((a, b) => a.table.localeCompare(b.table, 'he', { numeric: true }) || a.name.localeCompare(b.name, 'he')) : g }, [c.names, c.sort])
  const tables = useMemo(() => (c.tables.trim() ? parseTables(c.tables) : tablesOf(guests)), [c.tables, guests])
  const per = K.cols * K.rows, total = c.kind === 'table' ? tables.length : guests.length, pages = Math.max(1, Math.ceil(total / per))
  const [at, setAt] = useState(0), page = Math.min(at, pages - 1)
  const [step, setStep] = useState<number | null>(null)
  const node = useRef<HTMLDivElement>(null), { busy, run } = useBusy()
  const cw = px(K.w), ch = px(K.h), x0 = (W - cw * K.cols) / 2, y0 = (H - ch * K.rows) / 2

  const sheet = (n: number) => (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* Cutting lines, outside the cards only */}
      <div data-art="">
        {Array.from({ length: K.cols + 1 }, (_, i) => [0, 1].map((e) => <span key={`x${i}${e}`} style={{ position: 'absolute', left: x0 + i * cw, width: 1, height: 14, background: '#999', ...(e ? { top: y0 + K.rows * ch + 6 } : { top: y0 - 20 }) }} />))}
        {Array.from({ length: K.rows + 1 }, (_, i) => [0, 1].map((e) => <span key={`y${i}${e}`} style={{ position: 'absolute', top: y0 + i * ch, height: 1, width: 14, background: '#999', ...(e ? { left: x0 + K.cols * cw + 6 } : { left: x0 - 20 }) }} />))}
      </div>
      {Array.from({ length: per }, (_, i) => {
        const k = n * per + i, box: CSSProperties = { position: 'absolute', left: x0 + (i % K.cols) * cw, top: y0 + Math.floor(i / K.cols) * ch, width: cw, height: ch, overflow: 'hidden' }
        if (c.kind === 'table') return <div key={i} style={box}><Sign t={tables[k]} who={guests.filter((g) => g.table === tables[k])} c={c} th={th} w={cw} h={ch} /></div>
        if (c.kind === 'flat') return <div key={i} style={box}><Face g={guests[k]} c={c} th={th} w={cw} h={ch} /></div>
        return (
          <div key={i} style={box}>
            <div style={{ position: 'absolute', left: 0, top: 0, width: cw, height: ch / 2, transform: 'rotate(180deg)' }}><Face g={c.both ? guests[k] : undefined} c={c} th={th} w={cw} h={ch / 2} /></div>
            <div style={{ position: 'absolute', left: 0, top: ch / 2, width: cw, height: ch / 2 }}><Face g={guests[k]} c={c} th={th} w={cw} h={ch / 2} /></div>
            <span data-art="" style={{ position: 'absolute', left: 0, right: 0, top: ch / 2, borderTop: `1px dashed ${th.gold}`, opacity: .5 }} />
          </div>
        )
      })}
    </div>
  )
  const save = () => run(async () => {
    const back = page
    try {
      await saveManyPdf(() => node.current, pages, async (i) => { flushSync(() => setAt(i)); await new Promise((r) => requestAnimationFrame(r)) }, c.kind === 'table' ? 'Table signs' : 'Place cards', setStep)
    } finally { setStep(null); setAt(back) }
  })
  const things = c.kind === 'table' ? (total === 1 ? 'sign' : 'signs') : total === 1 ? 'card' : 'cards'
  const check = (k: 'showTable' | 'both' | 'sort' | 'who', label: string) => <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={c[k]} onChange={(e) => set(k, e.target.checked)} />{label}</label>

  return (
    <ToolLayout
      wideControls
      actions={<>
        <button className="btn btn-primary btn-sm" disabled={busy || !total} onClick={save}>{step !== null ? `Page ${step + 1} of ${pages}…` : busy ? 'Preparing…' : 'Download PDF to print'}</button>
        <ResetButton onReset={() => { reset(); setAt(0) }} />
        <span className="px-1 text-[15px] muted" role="status">{total} {things} on {pages} {pages === 1 ? 'page' : 'pages'}</span>
      </>}
      controls={<>
        <Seg label="What to print" value={c.kind} onChange={(v) => { set('kind', v); setAt(0) }} options={[['tent', 'Standing cards'], ['flat', 'Flat cards'], ['table', 'Table signs']]} />
        <Group title="Design"><ThemePicker piece={piece} value={th.id} onChange={(v) => set('theme', v)} /></Group>
        <Group title="Guests">
          <L label="One on each line, then a comma and the table"><textarea className="input min-h-56" data-clarity-mask="true" dir="auto" rows={9} value={c.names} spellCheck={false} onChange={(e) => set('names', e.target.value)} /></L>
          <p className="text-[14px] leading-relaxed muted">You can paste two columns straight from a spreadsheet. For two languages on one card write <span className="whitespace-nowrap">Moshe / משה</span>.</p>
          {c.kind === 'table' && <L label="Tables (empty = from the list)"><input className="input" dir="auto" value={c.tables} placeholder="1-20, Family" onChange={(e) => set('tables', e.target.value)} /></L>}
          {c.kind === 'table' ? check('who', 'Show who sits at the table') : <>{check('showTable', 'Show the table')}{c.kind === 'tent' && check('both', 'Name on both sides')}</>}
          {check('sort', 'Sort by table')}
        </Group>
        <Group title="Details">
          <L label="Small line (optional)"><input className="input" dir="auto" value={c.event} placeholder="Chana & Moshe" onChange={(e) => set('event', e.target.value)} /></L>
          {c.kind === 'table' && <Seg label="The word table" value={c.word} onChange={(v) => set('word', v)} options={[['both', 'Both'], ['en', 'Table'], ['he', 'שולחן'], ['none', 'None']]} />}
          <Seg label="Paper" value={c.paper} onChange={(v) => set('paper', v)} options={[['letter', PAPER.letter.label], ['a4', PAPER.a4.label]]} />
        </Group>
      </>}
    >
      <div data-clarity-mask="true"><PageView w={W} h={H} pageRef={node} className={K.wide ? '' : 'mx-auto max-w-[760px]'}>{sheet(page)}</PageView></div>
      {pages > 1 && <div className="mt-6 flex items-center justify-center gap-4 text-[15px]"><button className="btn btn-ghost btn-sm" disabled={busy || page === 0} onClick={() => setAt(page - 1)}>Previous</button><span className="tabular-nums muted">{page + 1} / {pages}</span><button className="btn btn-ghost btn-sm" disabled={busy || page >= pages - 1} onClick={() => setAt(page + 1)}>Next</button></div>}
      <PrintTip>Print on thick paper at 100% size (“Actual size”) and cut at the small lines. {c.kind === 'tent' ? 'Fold each card in the middle and it stands by itself.' : c.kind === 'table' ? 'Each sign is 5 × 7 inches, the size of a standard frame.' : 'Each card is 3.5 × 2 inches, the size of a business card.'} Empty cards at the end are for names you write in by hand.</PrintTip>
      <PrintTip>Your guest list stays in this browser. It is only stored if you save it to your account.</PrintTip>
    </ToolLayout>
  )
}
