import { useEffect, useMemo, useState } from 'react'
import { db } from './api'
import { useSite } from '@/lib/site'
import { cn } from '@/lib/utils'
import { useToast } from './ui'

interface Row { id: string; target: string; author_name: string; email: string | null; body: string; rating: number | null; status: 'published' | 'pending' | 'hidden'; reply: string | null; created_at: string }

const TONE = { published: 'bg-green-500/15 text-green-600', pending: 'bg-amber-500/15 text-amber-600', hidden: 'bg-[var(--surface-2)] muted' }
const LABEL = { published: 'Live', pending: 'Waiting', hidden: 'Hidden' }

export function CommentsAdmin() {
  const toast = useToast()
  const { bundle } = useSite()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<'all' | Row['status'] | 'reviews'>('all')
  const [replying, setReplying] = useState<string | null>(null)
  const [reply, setReply] = useState('')

  const load = () => db().rpc('admin_comments', { p_status: null }).then(({ data, error }) => {
    if (error) setErr(/admin_comments/.test(error.message) ? 'setup' : error.message); else setRows(data as Row[])
  })
  useEffect(() => { load() }, [])

  const where = useMemo(() => {
    const m = new Map<string, { label: string; href: string }>()
    for (const c of bundle.content) m.set(`${c.type}:${c.id}`, { label: c.title, href: c.type === 'article' ? `/ideas/${c.slug}` : c.type === 'creative' ? `/studio/${c.slug}` : `/lab/${c.slug}` })
    for (const p of bundle.projects) m.set(`project:${p.id}`, { label: p.title, href: `/projects/${p.slug}` })
    return (t: string) => m.get(t) ?? (t.startsWith('tool:') ? { label: `Tool: ${t.slice(5).replace(/-/g, ' ')}`, href: `/tools/${t.slice(5)}` } : { label: t, href: '#' })
  }, [bundle])

  const update = async (id: string, patch: Partial<Row>, done: string) => {
    const { error } = await db().from('comments').update(patch).eq('id', id)
    if (error) toast(error.message, 'error'); else { toast(done); load() }
  }
  const remove = async (id: string) => {
    if (!confirm('Delete this permanently?')) return
    const { error } = await db().from('comments').delete().eq('id', id)
    if (error) toast(error.message, 'error'); else { toast('Deleted'); load() }
  }

  if (err === 'setup') return <div className="tile max-w-xl rounded-2xl p-6"><h1 className="text-2xl font-[640]">One-time setup</h1><p className="mt-2 muted">Run <b>0009_engagement.sql</b> (or the updated setup_all.sql) in the Supabase SQL Editor, then refresh.</p></div>
  if (err) return <p role="alert" className="text-red-500">{err}</p>
  const shown = (rows ?? []).filter((r) => filter === 'all' || (filter === 'reviews' ? r.rating !== null : r.status === filter))
  const pending = (rows ?? []).filter((r) => r.status === 'pending').length

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Comments & reviews</h1>
        <p className="text-sm muted">Hide, delete or reply to what visitors post. To hold new posts for approval, turn it on in Settings.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {([['all', 'All'], ['pending', `Waiting${pending ? ` (${pending})` : ''}`], ['published', 'Live'], ['hidden', 'Hidden'], ['reviews', 'Reviews']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={cn('chip !h-9 !px-4', filter === k && '!bg-[var(--fg)] !text-[var(--bg)]')}>{l}</button>
        ))}
      </div>
      {!rows ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">Nothing here yet.</p> : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {shown.map((r) => {
            const w = where(r.target)
            return (
              <li key={r.id} className="tile grid gap-2 rounded-2xl p-4">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <b className="font-[600]">{r.author_name}</b><span className="truncate muted">{r.email}</span>
                  {r.rating ? <span className="text-amber-500">{'★'.repeat(r.rating)}<span className="text-[var(--faint)]">{'★'.repeat(5 - r.rating)}</span></span> : null}
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONE[r.status])}>{LABEL[r.status]}</span>
                  <span className="ml-auto text-xs muted">{new Date(r.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                </div>
                <a href={w.href} target="_blank" rel="noreferrer" className="w-fit text-xs underline muted">on {w.label}</a>
                <p className="whitespace-pre-line text-[15px]">{r.body}</p>
                {r.reply && replying !== r.id && <p className="rounded-xl bg-[var(--surface-2)] p-3 text-sm"><b className="font-[600]">Your reply:</b> {r.reply}</p>}
                {replying === r.id && (
                  <div className="grid gap-2">
                    <textarea className="input min-h-20 py-2" maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Your reply" autoFocus />
                    <div className="flex gap-2"><button className="btn btn-primary btn-sm" onClick={() => { update(r.id, { reply: reply.trim() || null }, reply.trim() ? 'Reply posted' : 'Reply removed'); setReplying(null) }}>Save reply</button><button className="btn btn-ghost btn-sm" onClick={() => setReplying(null)}>Cancel</button></div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {r.status !== 'published' && <button className="btn btn-primary btn-sm" onClick={() => update(r.id, { status: 'published' }, 'Now live')}>{r.status === 'pending' ? 'Approve' : 'Show again'}</button>}
                  {r.status !== 'hidden' && <button className="btn btn-ghost btn-sm" onClick={() => update(r.id, { status: 'hidden' }, 'Hidden')}>Hide</button>}
                  <button className="btn btn-ghost btn-sm" onClick={() => { setReplying(r.id); setReply(r.reply ?? '') }}>{r.reply ? 'Edit reply' : 'Reply'}</button>
                  <button className="btn btn-ghost btn-sm !text-red-500" onClick={() => remove(r.id)}>Delete</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
