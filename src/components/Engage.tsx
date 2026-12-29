import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { visitorClient, useVisitor } from '@/lib/account'
import { cn } from '@/lib/utils'
import { confirmDialog } from '@/lib/confirm'
import { CharacterCountInputGroup } from './cilo/b-input-group-26'
import { Rating, RatingClear, RatingGroup, RatingItem, RatingValue } from './cilo/rating/rating'

/* ---------- 👏 Claps ---------- */

const clapped = {
  has: (t: string) => { try { return (sessionStorage.getItem('se:clapped') || '').split(',').includes(t) } catch { return false } },
  add: (t: string) => { try { sessionStorage.setItem('se:clapped', [...(sessionStorage.getItem('se:clapped') || '').split(',').filter(Boolean), t].slice(-200).join(',')) } catch { /* */ } },
}

/** A clap button with the public count. One clap per visitor per item (checked by the server). */
export function Clap({ target, className }: { target: string; className?: string }) {
  const [n, setN] = useState<number | null>(null)
  const [done, setDone] = useState(clapped.has(target))
  const [pop, setPop] = useState(false)
  useEffect(() => {
    fetch(`/api/react?t=${encodeURIComponent(target)}`).then((r) => r.json()).then((j: { counts?: Record<string, number> }) => setN(j.counts?.[target] ?? 0)).catch(() => setN(0))
  }, [target])
  const clap = async () => {
    if (done) return
    setDone(true); clapped.add(target); setN((x) => (x ?? 0) + 1); setPop(true); setTimeout(() => setPop(false), 600)
    const r = await fetch('/api/react', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target }) }).catch(() => null)
    const j = r?.ok ? ((await r.json()) as { count?: number }) : null
    if (typeof j?.count === 'number') setN(j.count)
  }
  return (
    <button onClick={clap} aria-pressed={done} aria-label={done ? `You clapped. ${n ?? 0} claps` : 'Clap for this'} className={cn('btn btn-ghost btn-sm gap-2 tabular-nums', done && '!border-[var(--fg)]', className)}>
      <span aria-hidden className={cn('inline-block text-lg leading-none transition-transform duration-300', pop && 'scale-150')}>👏</span>
      <span>{n === null ? '' : n}</span>
    </button>
  )
}

/* ---------- Comments & reviews ---------- */

interface C { id: string; author_name: string; body: string; rating: number | null; status: string; reply: string | null; created_at: string; user_id: string }

/** Counts like the database's limit on comments, where most emoji are one character */
const commentLength = (s: string) => [...s.trim()].length
const RATING_WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/** Comments on articles and projects, or star reviews on tools (kind="review"). Posting needs an account. */
export function Comments({ target, kind = 'comment', title }: { target: string; kind?: 'comment' | 'review'; title?: string }) {
  const { ready, user } = useVisitor()
  const loc = useLocation()
  const [list, setList] = useState<C[] | null>(null)
  const [summary, setSummary] = useState<{ count: number; average: number | null } | null>(null)
  const [body, setBody] = useState('')
  const [rating, setRating] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const review = kind === 'review'

  const load = async () => {
    const c = await visitorClient(); if (!c) return setList([])
    const { data } = await c.from('comments').select('id, author_name, body, rating, status, reply, created_at, user_id').eq('target', target).order('created_at', { ascending: false }).limit(100)
    setList((data as C[]) ?? [])
    if (review) { const { data: s } = await c.rpc('review_summary', { p_target: target }); setSummary(s as { count: number; average: number | null }) }
  }
  useEffect(() => { load() }, [target, user?.id])

  const mine = list?.find((x) => x.user_id === user?.id && review)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    if (review && !rating) return setMsg({ text: 'Choose a star rating.' })
    if (body.trim().length < 2) return setMsg({ text: review ? 'Write a few words about it.' : 'Write a comment first.' })
    setBusy(true)
    try {
      const c = await visitorClient()
      const { data, error } = await c!.from('comments').insert({ target, body: body.trim(), ...(review ? { rating } : {}) }).select('status').single()
      if (error) throw new Error(/one_review_per_person|duplicate/.test(error.message) ? 'You’ve already reviewed this tool.' : /row-level|violates/.test(error.message) ? 'Your account can’t post right now.' : error.message)
      setBody(''); setRating(null)
      setMsg({ ok: true, text: (data as { status: string }).status === 'pending' ? 'Thanks! It will appear once it’s approved.' : review ? 'Thanks for your review!' : 'Posted.' })
      load()
    } catch (err) { setMsg({ text: (err as Error).message }) } finally { setBusy(false) }
  }
  const remove = async (id: string) => {
    if (!await confirmDialog({ title: review ? 'Delete your review?' : 'Delete your comment?', body: 'It disappears from the page right away. This can’t be undone.', action: 'Delete' })) return
    const c = await visitorClient(); await c?.from('comments').delete().eq('id', id); load()
  }

  const shown = (list ?? []).filter((x) => x.status === 'published' || x.user_id === user?.id)
  const heading = title ?? (review ? 'Reviews' : 'Comments')
  return (
    <section className="grid gap-5" aria-labelledby={`h-${target}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={`h-${target}`} className="h3">{heading}{shown.length ? <span className="muted"> · {shown.length}</span> : null}</h2>
        {review && summary && summary.count > 0 && <span className="flex items-center gap-2 text-sm muted"><Rating readOnly value={summary.average} aria-label="Average rating" /> <span aria-hidden>{summary.average} out of 5</span></span>}
      </div>

      {!ready ? null : !user ? (
        <p className="tile rounded-2xl px-4 py-3 text-[15px] muted">
          <Link to={`/account?next=${encodeURIComponent(loc.pathname)}`} className="font-medium text-[var(--fg)] underline">Sign in or create an account</Link> to {review ? 'write a review' : 'comment'}.
        </p>
      ) : mine ? (
        <p className="text-sm muted">You reviewed this tool. Thanks!</p>
      ) : (
        <form onSubmit={submit} className="tile grid gap-3 rounded-2xl p-4">
          {review && (
            <div className="grid gap-1.5 text-sm">
              <span id="review-rating" className="muted">Your rating</span>
              <Rating value={rating} onValueChange={setRating} size="lg" labels={{ words: RATING_WORDS }}>
                <RatingGroup aria-labelledby="review-rating"><RatingItem /></RatingGroup>
                <RatingValue>{(n, word) => (n ? word : 'Choose a rating')}</RatingValue>
                {rating !== null && <RatingClear>Clear</RatingClear>}
              </Rating>
            </div>
          )}
          <CharacterCountInputGroup label={review ? 'Your review' : 'Your comment'} limit={2000} count={commentLength} placeholder={review ? 'What did you like? What could be better?' : 'Add a comment…'} value={body} onValueChange={setBody} actionType="submit" busy={busy} actionLabel={busy ? 'Posting…' : review ? 'Post review' : 'Post comment'} className="max-w-none" />
          <p className="text-xs muted">Posting as {(user.user_metadata as { full_name?: string }).full_name || user.email}. Your email and phone aren’t shown.</p>
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-sm muted' : 'text-sm text-red-500'}>{msg.text}</p>}
        </form>
      )}

      {list === null ? <p className="text-sm muted">Loading…</p> : shown.length === 0 ? (
        <p className="text-sm muted">{review ? 'No reviews yet. Be the first.' : 'No comments yet. Start the conversation.'}</p>
      ) : (
        <ul className="grid gap-3">
          {shown.map((c) => (
            <li key={c.id} className="tile rounded-2xl p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--surface-2)] text-sm font-[600]">{c.author_name[0]?.toUpperCase()}</span>
                <span className="font-medium">{c.author_name}</span>
                {c.rating ? <Rating readOnly value={c.rating} size="sm" /> : null}
                <span className="text-xs muted">{new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                {c.status !== 'published' && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-600">Waiting for approval</span>}
                {c.user_id === user?.id && <button className="ml-auto text-xs underline muted" onClick={() => remove(c.id)}>Delete</button>}
              </div>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{c.body}</p>
              {c.reply && <div className="mt-3 rounded-xl bg-[var(--surface-2)] p-3 text-sm"><b className="font-[600]">Shloimy replied:</b> <span className="whitespace-pre-line">{c.reply}</span></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Claps + comments block for the bottom of an article, project or creative piece. */
export function Engagement({ target, comments = true }: { target: string; comments?: boolean }) {
  return (
    <div className="grid gap-10">
      <div className="flex items-center gap-3 border-t hairline pt-6"><Clap target={target} /><span className="text-sm muted">Enjoyed this? Give it a clap.</span></div>
      {comments && <Comments target={target} />}
    </div>
  )
}
