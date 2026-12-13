import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CopySettings, Group, L, ResetButton, TemplatePicker, ToolLayout, useFullscreen, useToolState } from '../kit'
import { useToolTemplates } from '../templates'
import { Confetti } from '@/components/Confetti'
import { downloadJson } from '@/lib/download'
import { cn, uid } from '@/lib/utils'
import { IconPlus, IconTrash, IconUp, IconDown, IconDownload } from '@/components/Icons'

interface Q { id: string; text: string; options: string[]; correct: number; seconds: number }
interface Game { title: string; questions: Q[]; teams: string[]; points: number }
const q = (text: string, options: string[], correct: number): Q => ({ id: uid(), text, options, correct, seconds: 20 })
const DEFAULTS: Game = {
  title: 'Family Trivia Night', points: 10, teams: ['Team Blue', 'Team Gold'],
  questions: [
    q('How many days does a regular Hebrew year have?', ['354', '365', '360', '384'], 0),
    q('Which planet is known as the Red Planet?', ['Venus', 'Mars', 'Jupiter', 'Mercury'], 1),
    q('What is the largest ocean on Earth?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3),
  ],
}
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export default function PartyGame() {
  const { state: g, set, patch, reset, setState } = useToolState<Game>('party-game', DEFAULTS)
  const [playing, setPlaying] = useState(false)
  const templates = useToolTemplates<Game>('party-game')
  const upd = (id: string, p: Partial<Q>) => set('questions', g.questions.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const move = (i: number, d: number) => { const a = [...g.questions]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('questions', a) }
  const importJson = async (f?: File) => {
    if (!f) return
    try {
      const d = JSON.parse(await f.text()) as Game
      if (!Array.isArray(d.questions)) throw new Error('missing questions')
      setState({ ...DEFAULTS, ...d, questions: d.questions.map((x) => ({ ...q('', ['', ''], 0), ...x, id: uid() })) })
    } catch (e) { alert('That file isn’t a saved game: ' + (e as Error).message) }
  }
  const valid = g.questions.filter((x) => x.text.trim() && x.options.filter((o) => o.trim()).length >= 2)
  if (playing) return <Play game={{ ...g, questions: valid }} onExit={() => setPlaying(false)} />
  return (
    <ToolLayout
      actions={<>
        <button className="btn btn-primary btn-sm" disabled={!valid.length || !g.teams.length} onClick={() => setPlaying(true)}>Start the game</button>
        <button className="btn btn-ghost btn-sm" onClick={() => downloadJson(g, `${g.title.replace(/\W+/g, '-').toLowerCase() || 'game'}.json`)}><IconDownload width={16} />Save game file</button>
        <label className="btn btn-ghost btn-sm cursor-pointer">Open game file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => importJson(e.target.files?.[0])} /></label>
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <TemplatePicker templates={templates} onPick={(t) => patch(t)} />
        <Group title="Game">
          <L label="Title"><input className="input" value={g.title} onChange={(e) => set('title', e.target.value)} /></L>
          <L label="Points per correct answer"><input type="number" min={1} className="input" value={g.points} onChange={(e) => set('points', Math.max(1, Number(e.target.value)))} /></L>
        </Group>
        <Group title={`Teams or players (${g.teams.length})`}>
          {g.teams.map((t, i) => (
            <div key={i} className="flex gap-2"><input className="input" value={t} onChange={(e) => set('teams', g.teams.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Team ${i + 1}`} /><button className="btn-icon shrink-0" aria-label="Remove team" onClick={() => set('teams', g.teams.filter((_, j) => j !== i))}><IconTrash /></button></div>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => set('teams', [...g.teams, `Team ${g.teams.length + 1}`])}><IconPlus width={16} />Add team</button>
        </Group>
        <p className="text-sm muted">Questions save automatically on this device. Use “Save game file” to keep a copy or move it to another computer.</p>
        <CopySettings data={g} />
      </>}
    >
      <div className="grid gap-4">
        {g.questions.map((x, i) => (
          <div key={x.id} className="tile rounded-[22px] p-5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium muted">Question {i + 1}</span><span className="flex-1" />
              <button className="btn-icon !h-8 !w-8" onClick={() => move(i, -1)} aria-label="Move up"><IconUp /></button>
              <button className="btn-icon !h-8 !w-8" onClick={() => move(i, 1)} aria-label="Move down"><IconDown /></button>
              <button className="btn-icon !h-8 !w-8" onClick={() => set('questions', g.questions.filter((y) => y.id !== x.id))} aria-label="Delete question"><IconTrash /></button>
            </div>
            <textarea className="input mt-3 !text-lg" rows={2} dir="auto" placeholder="Type the question" value={x.text} onChange={(e) => upd(x.id, { text: e.target.value })} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {x.options.map((o, j) => (
                <div key={j} className="flex items-center gap-2">
                  <button type="button" onClick={() => upd(x.id, { correct: j })} aria-label={`Mark ${LETTERS[j]} as correct`} aria-pressed={x.correct === j} className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-[650] transition', x.correct === j ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--surface-2)] muted')}>{LETTERS[j]}</button>
                  <input className="input" dir="auto" value={o} placeholder={`Answer ${LETTERS[j]}`} onChange={(e) => upd(x.id, { options: x.options.map((y, k) => (k === j ? e.target.value : y)) })} />
                  {x.options.length > 2 && <button className="btn-icon shrink-0 !h-8 !w-8" aria-label="Remove answer" onClick={() => upd(x.id, { options: x.options.filter((_, k) => k !== j), correct: x.correct === j ? 0 : x.correct > j ? x.correct - 1 : x.correct })}>×</button>}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm muted">
              {x.options.length < 6 && <button className="btn btn-ghost btn-sm" onClick={() => upd(x.id, { options: [...x.options, ''] })}>Add answer</button>}
              <label className="flex items-center gap-2">Timer <input type="number" min={0} max={300} className="input !h-8 !w-20" value={x.seconds} onChange={(e) => upd(x.id, { seconds: Math.max(0, Number(e.target.value)) })} /> seconds (0 = none)</label>
              <span>Tap a letter to mark the right answer.</span>
            </div>
          </div>
        ))}
        <button className="btn btn-ghost" onClick={() => set('questions', [...g.questions, q('', ['', '', '', ''], 0)])}><IconPlus width={16} />Add question</button>
      </div>
    </ToolLayout>
  )
}

type Phase = 'intro' | 'question' | 'reveal' | 'score' | 'final'

function Play({ game, onExit }: { game: Game; onExit: () => void }) {
  const fs = useFullscreen<HTMLDivElement>()
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState<Phase>('intro')
  const [scores, setScores] = useState<number[]>(() => game.teams.map(() => 0))
  const [votes, setVotes] = useState<number[]>([])
  const [right, setRight] = useState<Set<number>>(new Set())
  const [left, setLeft] = useState(0)
  const Q = game.questions[i]
  useEffect(() => { fs.toggle().catch(() => {}) }, [])
  useEffect(() => {
    if (phase !== 'question' || !Q?.seconds) return
    setLeft(Q.seconds)
    const t = setInterval(() => setLeft((s) => (s <= 1 ? (clearInterval(t), 0) : s - 1)), 1000)
    return () => clearInterval(t)
  }, [phase, i])
  const next = () => {
    if (phase === 'intro') { setPhase('question'); setVotes(Q.options.map(() => 0)) }
    else if (phase === 'question') setPhase('reveal')
    else if (phase === 'reveal') setPhase('score')
    else if (phase === 'score') {
      setScores((s) => s.map((v, k) => v + (right.has(k) ? game.points : 0))); setRight(new Set())
      if (i + 1 < game.questions.length) { setI(i + 1); setPhase('question'); setVotes(game.questions[i + 1].options.map(() => 0)) } else setPhase('final')
    }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.key === 'ArrowRight' || e.key === ' ') && (e.target as HTMLElement).tagName !== 'INPUT') { e.preventDefault(); next() } if (e.key === 'Escape' && !document.fullscreenElement) onExit() }
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on)
  })
  const totalVotes = votes.reduce((a, b) => a + b, 0)
  const ranking = game.teams.map((t, k) => ({ t, s: scores[k] })).sort((a, b) => b.s - a.s)
  return (
    <div ref={fs.ref} className="fixed inset-0 z-[150] flex flex-col bg-black text-white" style={{ fontFamily: '"Inter Variable", sans-serif' }}>
      <Confetti fire={phase === 'final'} />
      <div className="flex items-center justify-between px-6 py-4 text-sm text-white/60">
        <span>{game.title}</span>
        <span>{phase !== 'intro' && phase !== 'final' && `Question ${i + 1} of ${game.questions.length}`}</span>
        <button className="rounded-full bg-white/10 px-4 py-2 text-white" onClick={async () => { if (document.fullscreenElement) await document.exitFullscreen(); onExit() }}>End game</button>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-[6vw]">
        <AnimatePresence mode="wait">
          {phase === 'intro' && (
            <motion.div key="intro" className="text-center" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <div className="text-[clamp(3rem,9vw,8rem)] font-[680] leading-none tracking-[-0.05em]">{game.title}</div>
              <div className="mt-6 text-xl text-white/60">{game.teams.join(' · ')}</div>
            </motion.div>
          )}
          {(phase === 'question' || phase === 'reveal') && Q && (
            <motion.div key={'q' + i} className="w-full max-w-6xl" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.5 }}>
              <div className="flex items-start justify-between gap-6">
                <h2 dir="auto" className="text-[clamp(1.8rem,4.6vw,4.2rem)] font-[640] leading-[1.05] tracking-[-0.035em]">{Q.text}</h2>
                {phase === 'question' && Q.seconds > 0 && <div className={cn('grid h-24 w-24 shrink-0 place-items-center rounded-full border-4 text-4xl font-[650] tabular-nums', left <= 5 ? 'border-red-500 text-red-400' : 'border-white/30')}>{left}</div>}
              </div>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                {Q.options.map((o, j) => {
                  const correct = phase === 'reveal' && j === Q.correct
                  const wrong = phase === 'reveal' && j !== Q.correct
                  const pct = totalVotes ? (votes[j] / totalVotes) * 100 : 0
                  return (
                    <motion.div key={j} animate={{ scale: correct ? 1.03 : 1, opacity: wrong ? 0.35 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                      className={cn('relative overflow-hidden rounded-3xl border-2 p-6', correct ? 'border-white bg-white text-black' : 'border-white/15 bg-white/5')}>
                      {phase === 'reveal' && totalVotes > 0 && <motion.div className={cn('absolute inset-y-0 left-0', correct ? 'bg-black/10' : 'bg-white/10')} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }} />}
                      <div className="relative flex items-center gap-4">
                        <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl font-[700]', correct ? 'bg-black text-white' : 'bg-white/10')}>{LETTERS[j]}</span>
                        <span dir="auto" className="flex-1 text-[clamp(1.2rem,2.4vw,2rem)] font-[560]">{o}</span>
                        {phase === 'question' ? (
                          <span className="flex items-center gap-1 text-sm text-white/50" title="Votes (optional)">
                            <button className="h-8 w-8 rounded-full bg-white/10" onClick={() => setVotes((v) => v.map((x, k) => (k === j ? Math.max(0, x - 1) : x)))} aria-label="Remove vote">−</button>
                            <span className="w-6 text-center tabular-nums">{votes[j] || 0}</span>
                            <button className="h-8 w-8 rounded-full bg-white/10" onClick={() => setVotes((v) => v.map((x, k) => (k === j ? x + 1 : x)))} aria-label="Add vote">+</button>
                          </span>
                        ) : totalVotes > 0 && <span className="text-lg tabular-nums">{Math.round(pct)}%</span>}
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </motion.div>
          )}
          {phase === 'score' && (
            <motion.div key="score" className="w-full max-w-3xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <h2 className="text-center text-4xl font-[640] tracking-[-0.03em]">Who got it right?</h2>
              <p className="mt-2 text-center text-white/60">Tap every team that answered “{Q.options[Q.correct]}”.</p>
              <div className="mt-10 grid gap-3 sm:grid-cols-2">
                {game.teams.map((t, k) => (
                  <button key={k} onClick={() => setRight((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })} aria-pressed={right.has(k)} className={cn('flex items-center justify-between rounded-2xl border-2 px-6 py-5 text-xl font-[580] transition', right.has(k) ? 'border-white bg-white text-black' : 'border-white/15')}>
                    <span>{t}</span><span className="tabular-nums opacity-70">{scores[k]}{right.has(k) && ` + ${game.points}`}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
          {phase === 'final' && (
            <motion.div key="final" className="w-full max-w-3xl text-center" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="text-xl text-white/60">{ranking[0].s === ranking[1]?.s ? 'It’s a tie!' : 'The winner is'}</div>
              <div className="mt-3 text-[clamp(3rem,10vw,9rem)] font-[700] leading-none tracking-[-0.05em]">{ranking[0].s === ranking[1]?.s ? ranking.filter((r) => r.s === ranking[0].s).map((r) => r.t).join(' & ') : ranking[0].t}</div>
              <ol className="mx-auto mt-12 grid max-w-md gap-2 text-left">
                {ranking.map((r, k) => <motion.li key={r.t} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + k * 0.12 }} className="flex justify-between rounded-xl bg-white/5 px-5 py-3 text-lg"><span>{k + 1}. {r.t}</span><span className="tabular-nums">{r.s}</span></motion.li>)}
              </ol>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center justify-between px-6 py-5">
        <div className="flex gap-4 text-sm text-white/60">{game.teams.map((t, k) => <span key={k}>{t}: <b className="tabular-nums text-white">{scores[k]}</b></span>)}</div>
        {phase !== 'final' ? <button onClick={next} className="rounded-full bg-white px-7 py-3 font-[620] text-black">{{ intro: 'Start', question: 'Reveal answer', reveal: 'Scores', score: i + 1 < game.questions.length ? 'Next question' : 'Final results' }[phase]}</button>
          : <button onClick={() => { setI(0); setScores(game.teams.map(() => 0)); setPhase('intro') }} className="rounded-full bg-white px-7 py-3 font-[620] text-black">Play again</button>}
      </div>
    </div>
  )
}
