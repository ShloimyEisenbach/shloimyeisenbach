import { motion } from 'motion/react'
import { Group, ResetButton, ToolLayout, useToolState } from '../kit'
import { IconPlus, IconTrash } from '@/components/Icons'
import { cn, uid } from '@/lib/utils'
import { downloadText } from '@/lib/download'

interface Opt { id: string; name: string; pros: string; cons: string }
interface Crit { id: string; name: string; weight: number }
interface Cfg { question: string; options: Opt[]; criteria: Crit[]; scores: Record<string, number> }
const o = (name: string): Opt => ({ id: uid(), name, pros: '', cons: '' })
const k = (name: string, weight: number): Crit => ({ id: uid(), name, weight })
const DEFAULTS: Cfg = { question: 'Which venue should we book?', options: [o('Garden hall'), o('Hotel ballroom'), o('Backyard')], criteria: [k('Cost', 5), k('Capacity', 4), k('Location', 3), k('Atmosphere', 3)], scores: {} }

export default function Decision() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('decision', DEFAULTS)
  const score = (oid: string, cid: string) => c.scores[`${oid}:${cid}`] ?? 5
  const totalW = c.criteria.reduce((s, x) => s + x.weight, 0) || 1
  const results = c.options.map((op) => ({ op, total: c.criteria.reduce((s, cr) => s + score(op.id, cr.id) * cr.weight, 0) / totalW })).sort((a, b) => b.total - a.total)
  const top = results[0]
  const close = results[1] && top.total - results[1].total < 0.3
  const csv = () => downloadText([['Option', ...c.criteria.map((x) => `${x.name} (weight ${x.weight})`), 'Weighted score'].join(','), ...c.options.map((op) => [JSON.stringify(op.name), ...c.criteria.map((cr) => score(op.id, cr.id)), (results.find((r) => r.op.id === op.id)!.total).toFixed(2)].join(','))].join('\n'), 'decision.csv', 'text/csv')
  return (
    <ToolLayout
      wideControls
      actions={<><button className="btn btn-ghost btn-sm" onClick={csv}>Export CSV</button><button className="btn btn-ghost btn-sm" onClick={() => print()}>Print</button><ResetButton onReset={reset} /></>}
      controls={<>
        <Group title="The decision"><input className="input" value={c.question} onChange={(e) => set('question', e.target.value)} aria-label="Question" /></Group>
        <Group title="Options">
          {c.options.map((op) => (
            <details key={op.id} className="rounded-xl bg-[var(--surface-2)] p-2">
              <summary className="flex cursor-pointer items-center gap-2"><input className="input !h-9 flex-1" value={op.name} onChange={(e) => set('options', c.options.map((x) => (x.id === op.id ? { ...x, name: e.target.value } : x)))} onClick={(e) => e.stopPropagation()} aria-label="Option name" /><button className="btn-icon shrink-0" aria-label="Remove option" onClick={() => set('options', c.options.filter((x) => x.id !== op.id))}><IconTrash /></button></summary>
              <div className="mt-2 grid gap-2">
                <textarea className="input !text-sm" rows={2} placeholder="Pros (one per line)" value={op.pros} onChange={(e) => set('options', c.options.map((x) => (x.id === op.id ? { ...x, pros: e.target.value } : x)))} />
                <textarea className="input !text-sm" rows={2} placeholder="Cons (one per line)" value={op.cons} onChange={(e) => set('options', c.options.map((x) => (x.id === op.id ? { ...x, cons: e.target.value } : x)))} />
              </div>
            </details>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => set('options', [...c.options, o(`Option ${c.options.length + 1}`)])}><IconPlus width={16} />Add option</button>
        </Group>
        <Group title="What matters (weight 1–5)">
          {c.criteria.map((cr) => (
            <div key={cr.id} className="grid grid-cols-[1fr_110px_auto] items-center gap-2">
              <input className="input !h-9" value={cr.name} onChange={(e) => set('criteria', c.criteria.map((x) => (x.id === cr.id ? { ...x, name: e.target.value } : x)))} aria-label="Criterion" />
              <input type="range" min={1} max={5} value={cr.weight} onChange={(e) => set('criteria', c.criteria.map((x) => (x.id === cr.id ? { ...x, weight: Number(e.target.value) } : x)))} aria-label={`${cr.name} weight`} />
              <button className="btn-icon !h-8 !w-8" aria-label="Remove criterion" onClick={() => set('criteria', c.criteria.filter((x) => x.id !== cr.id))}><IconTrash /></button>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => set('criteria', [...c.criteria, k('New factor', 3)])}><IconPlus width={16} />Add factor</button>
        </Group>
      </>}
    >
      <div className="grid gap-5 print-area">
        <h2 className="h3">{c.question}</h2>
        <div className="tile overflow-x-auto rounded-[22px] p-2">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr><th className="p-3 text-left font-medium muted">Score each option 1–10</th>{c.options.map((op) => <th key={op.id} className="p-3 text-center font-[600]">{op.name}</th>)}</tr></thead>
            <tbody>
              {c.criteria.map((cr) => (
                <tr key={cr.id} className="border-t hairline">
                  <td className="p-3">{cr.name} <span className="muted">×{cr.weight}</span></td>
                  {c.options.map((op) => <td key={op.id} className="p-2 text-center"><input type="number" min={1} max={10} className="input !h-9 !w-16 text-center" value={score(op.id, cr.id)} onChange={(e) => patch({ scores: { ...c.scores, [`${op.id}:${cr.id}`]: Math.min(10, Math.max(1, Number(e.target.value) || 1)) } })} aria-label={`${op.name} – ${cr.name}`} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-2">
          {results.map((r, i) => (
            <div key={r.op.id} className={cn('relative overflow-hidden rounded-2xl p-4', i === 0 ? 'bg-[var(--fg)] text-[var(--bg)]' : 'tile')}>
              <motion.div className="absolute inset-y-0 left-0 bg-current/10" animate={{ width: `${r.total * 10}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
              <div className="relative flex justify-between"><span className="font-[600]">{i + 1}. {r.op.name}</span><span className="tabular-nums">{r.total.toFixed(1)} / 10</span></div>
              {(r.op.pros || r.op.cons) && <div className="relative mt-2 grid gap-1 text-sm opacity-80 sm:grid-cols-2"><div>{r.op.pros.split('\n').filter(Boolean).map((p, j) => <div key={j}>+ {p}</div>)}</div><div>{r.op.cons.split('\n').filter(Boolean).map((p, j) => <div key={j}>− {p}</div>)}</div></div>}
            </div>
          ))}
        </div>
        {top && <p className="text-lg">{close ? `It’s close between ${top.op.name} and ${results[1].op.name}. Look again at the factors that matter most.` : `${top.op.name} comes out ahead based on what you said matters.`}</p>}
      </div>
    </ToolLayout>
  )
}
