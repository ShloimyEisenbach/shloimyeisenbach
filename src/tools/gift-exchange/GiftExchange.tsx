import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Group, L, ResetButton, ToolLayout, useToolState } from '../kit'
import { matchGivers } from './match'
import { IconPlus, IconTrash } from '@/components/Icons'

interface Cfg { title: string; budget: string; date: string; text: string; exclude: [string, string][]; result: Record<string, string> | null }
const DEFAULTS: Cfg = { title: 'Family gift exchange', budget: '$25', date: '', text: 'Avi\nBracha\nChaim\nDina\nEli\nFrady', exclude: [], result: null }

export default function GiftExchange() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('gift-exchange', DEFAULTS)
  const people = [...new Set(c.text.split('\n').map((s) => s.trim()).filter(Boolean))]
  const [err, setErr] = useState('')
  const [reveal, setReveal] = useState<string | null>(null)
  const [shown, setShown] = useState(false)
  const draw = () => {
    setErr('')
    if (people.length < 3) return setErr('Add at least three people.')
    const r = matchGivers(people, c.exclude.filter(([a, b]) => people.includes(a) && people.includes(b)))
    if (!r) return setErr('No valid matching exists with these exclusions. Remove one and try again.')
    patch({ result: r })
  }
  return (
    <ToolLayout
      actions={<>
        <button className="btn btn-primary btn-sm" onClick={draw}>{c.result ? 'Draw again' : 'Draw names'}</button>
        {c.result && <button className="btn btn-ghost btn-sm" onClick={() => print()}>Print slips</button>}
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <Group title="Exchange">
          <L label="Name"><input className="input" value={c.title} onChange={(e) => set('title', e.target.value)} /></L>
          <div className="grid grid-cols-2 gap-3"><L label="Budget"><input className="input" value={c.budget} onChange={(e) => set('budget', e.target.value)} /></L><L label="Exchange date"><input type="date" className="input" value={c.date} onChange={(e) => set('date', e.target.value)} /></L></div>
          <L label={`Participants, one per line (${people.length})`}><textarea className="input" rows={8} dir="auto" value={c.text} onChange={(e) => patch({ text: e.target.value, result: null })} /></L>
        </Group>
        <Group title="Keep apart (e.g. couples)">
          {c.exclude.map(([a, b], i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              {[a, b].map((v, j) => <select key={j} className="input !h-9" value={v} onChange={(e) => set('exclude', c.exclude.map((p, k) => (k === i ? (j ? [p[0], e.target.value] : [e.target.value, p[1]]) as [string, string] : p)))}>{people.map((p) => <option key={p}>{p}</option>)}</select>)}
              <button className="btn-icon !h-9 !w-9" aria-label="Remove pair" onClick={() => set('exclude', c.exclude.filter((_, k) => k !== i))}><IconTrash /></button>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm" disabled={people.length < 2} onClick={() => set('exclude', [...c.exclude, [people[0], people[1]]])}><IconPlus width={16} />Add pair</button>
        </Group>
        {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      </>}
    >
      {!c.result ? (
        <div className="tile grid min-h-[360px] place-items-center rounded-[28px] p-8 text-center"><div><div className="text-6xl">❖</div><p className="mt-4 text-lg">Add everyone, set any pairs to keep apart, then draw names.</p><p className="mt-1 muted">Nobody will draw themselves. The draw stays on this device.</p></div></div>
      ) : (
        <div className="grid gap-5">
          <div className="no-print tile rounded-[24px] p-6">
            <h2 className="h3">Pass the device around</h2>
            <p className="mt-1 muted">Each person taps their name to see who they’re buying for, then hides it before passing it on.</p>
            <div className="mt-5 flex flex-wrap gap-2">{people.map((p) => <button key={p} className="chip !h-10 !text-[15px]" onClick={() => { setReveal(p); setShown(false) }}>{p}</button>)}</div>
            <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />Organizer view: show the full list</label>
            {shown && <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{people.map((p) => <li key={p}>{p} → <b>{c.result![p]}</b></li>)}</ul>}
          </div>
          <div className="hidden grid-cols-2 gap-4 print:grid">
            {people.map((p) => (
              <div key={p} className="break-inside-avoid rounded-xl border-2 border-dashed border-black p-6 text-black">
                <div className="text-sm">{c.title}</div><div className="mt-3 text-lg">{p}, you’re buying a gift for</div><div className="mt-1 text-3xl font-bold">{c.result![p]}</div>
                <div className="mt-3 text-sm">{c.budget && `Budget ${c.budget}`}{c.date && ` · ${new Date(c.date + 'T12:00').toLocaleDateString()}`}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <AnimatePresence>
        {reveal && c.result && (
          <motion.div className="fixed inset-0 z-[150] grid place-items-center bg-black p-6 text-center text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div>
              <div className="text-xl text-white/60">{reveal}, you’re buying a gift for</div>
              <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3, type: 'spring' }} className="mt-4 text-[clamp(3rem,12vw,8rem)] font-[700] tracking-[-0.04em]">{c.result[reveal]}</motion.div>
              {c.budget && <div className="mt-4 text-white/60">Budget {c.budget}</div>}
              <button className="mt-10 rounded-full bg-white px-8 py-3 font-medium text-black" onClick={() => setReveal(null)}>Hide and pass on</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ToolLayout>
  )
}
