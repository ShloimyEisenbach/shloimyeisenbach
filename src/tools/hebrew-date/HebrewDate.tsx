import { useMemo, useState } from 'react'
import { HDate, HebrewCalendar, months, flags } from '@hebcal/core'
import { Group, L, Seg, ToolLayout } from '../kit'

const HEB_MONTHS = [['Nisan', months.NISAN], ['Iyyar', months.IYYAR], ['Sivan', months.SIVAN], ['Tamuz', months.TAMUZ], ['Av', months.AV], ['Elul', months.ELUL], ['Tishrei', months.TISHREI], ['Cheshvan', months.CHESHVAN], ['Kislev', months.KISLEV], ['Tevet', months.TEVET], ['Shvat', months.SHVAT], ['Adar', months.ADAR_I], ['Adar II', months.ADAR_II]] as const

export default function HebrewDate() {
  const [mode, setMode] = useState<'g2h' | 'h2g'>('g2h')
  const today = new HDate()
  const [g, setG] = useState(new Date().toISOString().slice(0, 10))
  const [after, setAfter] = useState(false)
  const [hd, setHd] = useState({ d: today.getDate(), m: today.getMonth(), y: today.getFullYear() })
  const [il, setIl] = useState(false)

  const result = useMemo(() => {
    try {
      let h: HDate
      if (mode === 'g2h') { const [y, m, d] = g.split('-').map(Number); h = new HDate(new Date(y, m - 1, d)); if (after) h = h.next() }
      else {
        let m = hd.m
        if (!HDate.isLeapYear(hd.y) && m === months.ADAR_II) m = months.ADAR_I
        const max = HDate.daysInMonth(m, hd.y)
        h = new HDate(Math.min(hd.d, max), m, hd.y)
      }
      const greg = h.greg()
      const hol = (HebrewCalendar.getHolidaysOnDate(h, il) || []).filter((e) => !(e.getFlags() & flags.DAF_YOMI)).map((e) => e.render('en'))
      const sat = h.onOrAfter(6)
      const parsha = HebrewCalendar.calendar({ start: sat, end: sat, sedrot: true, il, noHolidays: true }).find((e) => e.getFlags() & flags.PARSHA_HASHAVUA)?.render('en')
      const next = Array.from({ length: 6 }, (_, i) => {
        const yy = (mode === 'g2h' ? new HDate().getFullYear() : hd.y) + i
        try { const x = new HDate(Math.min(h.getDate(), HDate.daysInMonth(h.getMonth() === months.ADAR_II && !HDate.isLeapYear(yy) ? months.ADAR_I : h.getMonth(), yy)), h.getMonth() === months.ADAR_II && !HDate.isLeapYear(yy) ? months.ADAR_I : h.getMonth() === months.ADAR_I && !HDate.isLeapYear(yy) ? months.ADAR_I : h.getMonth(), yy); return { y: yy, g: x.greg() } } catch { return null }
      }).filter((x): x is { y: number; g: Date } => !!x && x.g.getTime() >= Date.now() - 864e5).slice(0, 5)
      return { h, greg, hol, parsha, next, err: '' }
    } catch (e) { return { err: (e as Error).message } as const }
  }, [mode, g, after, hd, il])

  return (
    <ToolLayout
      controls={<>
        <Seg label="Direction" value={mode} onChange={setMode} options={[['g2h', 'English → Hebrew'], ['h2g', 'Hebrew → English']]} />
        {mode === 'g2h' ? (
          <Group title="English date">
            <L label="Date"><input type="date" className="input" value={g} onChange={(e) => setG(e.target.value)} /></L>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={after} onChange={(e) => setAfter(e.target.checked)} />After sunset (the Hebrew day has begun)</label>
          </Group>
        ) : (
          <Group title="Hebrew date">
            <div className="grid grid-cols-[80px_1fr] gap-3">
              <L label="Day"><input type="number" min={1} max={30} className="input" value={hd.d} onChange={(e) => setHd({ ...hd, d: Math.min(30, Math.max(1, Number(e.target.value))) })} /></L>
              <L label="Month"><select className="input" value={hd.m} onChange={(e) => setHd({ ...hd, m: Number(e.target.value) })}>{HEB_MONTHS.map(([n, v]) => <option key={n} value={v}>{n === 'Adar' ? 'Adar / Adar I' : n}</option>)}</select></L>
            </div>
            <L label="Year"><input type="number" min={3762} max={6000} className="input" value={hd.y} onChange={(e) => setHd({ ...hd, y: Number(e.target.value) })} /></L>
          </Group>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={il} onChange={(e) => setIl(e.target.checked)} />Israel holiday schedule</label>
      </>}
    >
      {'h' in result && result.h ? (
        <div className="grid gap-4">
          <div className="rounded-[28px] bg-[var(--fg)] p-8 text-[var(--bg)] md:p-12">
            <div dir="rtl" className="he text-[clamp(2.6rem,7vw,5.5rem)] leading-tight" lang="he">{result.h.renderGematriya()}</div>
            <div className="mt-3 text-[clamp(1.3rem,2.6vw,2rem)] font-[560] tracking-[-0.02em]">{result.h.render('en')}</div>
            <div className="mt-6 border-t border-current/20 pt-5 text-lg opacity-80">{result.greg.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}{mode === 'g2h' && after ? ' (evening)' : ''}</div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="tile rounded-[22px] p-6"><div className="text-sm muted">Holidays and observances</div><div className="mt-2 text-lg">{result.hol.length ? result.hol.join(', ') : 'None on this day'}</div></div>
            <div className="tile rounded-[22px] p-6"><div className="text-sm muted">Parsha of the week</div><div className="mt-2 text-lg">{result.parsha || '—'}</div></div>
          </div>
          {result.next.length > 0 && (
            <div className="tile rounded-[22px] p-6">
              <div className="text-sm muted">This Hebrew date in the coming years — useful for birthdays and yahrzeits</div>
              <ul className="mt-3 grid gap-1.5">{result.next.map((n) => <li key={n.y} className="flex justify-between gap-4"><span>{n.y}</span><span className="muted">{n.g.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })} (begins the evening before)</span></li>)}</ul>
            </div>
          )}
        </div>
      ) : <p role="alert" className="text-red-500">That date doesn’t exist: {'err' in result ? result.err : ''}</p>}
    </ToolLayout>
  )
}
