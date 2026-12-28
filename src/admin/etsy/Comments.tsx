import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../ui'
import { MAX_COMMENT, addComment, deleteComment, loadComments, nameOf, type Comment, type Todo, type TodoData } from './todoData'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Comments on one to-do, between the owner and the person it's for. The database hides what was said while it was somebody else's. */
export function Comments({ todo, data, owner, onChange }: { todo: Todo; data: TodoData; owner: boolean; onChange: () => void }) {
  const toast = useToast()
  const [list, setList] = useState<Comment[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => loadComments(todo.id).then((c) => { setList(c); setFailed(false) }, () => setFailed(true)), [todo.id])
  useEffect(() => { load() }, [load])
  const run = async (job: Promise<void>) => {
    setBusy(true)
    let ok = true
    try { await job } catch (e) { ok = false; toast((e as Error).message, 'error') }
    await load(); onChange(); setBusy(false)
    return ok
  }
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (text.trim() && (await run(addComment(todo.id, text.trim())))) setText('')
  }
  const reader = !owner ? 'Only you and the owner can read these.'
    : !todo.assigned_to || todo.assigned_to === data.me ? 'Only you can read these. If you give this to-do to someone, they see only what is written after that.'
      : `Only you and ${nameOf(todo.assigned_to, data, owner)} can read these. If you give this to-do to someone else, they see only what is written after that.`
  return (
    <section aria-label="Comments" className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-5 hairline">
      <div><h3 className="font-[620]">Comments</h3><p className="text-sm muted">{reader}</p></div>
      {failed && <p role="alert" className="text-sm">Couldn’t load the comments. <button type="button" className="underline" onClick={load}>Try again</button></p>}
      {!list ? !failed && <p className="text-sm muted">Loading…</p> : list.length > 0 && (
        <ul className="grid gap-2">{list.map((c) => {
          const name = nameOf(c.created_by, data, owner)
          return (
            <li key={c.id} className="rounded-xl bg-[var(--surface-2)] px-4 py-3">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 break-words"><b className="font-medium">{name[0].toUpperCase() + name.slice(1)}</b> <span className="muted">{when(c.created_at)}</span></span>
                {(owner || c.created_by === data.me) && <button type="button" className="shrink-0 underline underline-offset-4 muted" disabled={busy} aria-label={`Delete the comment “${c.body.slice(0, 40)}”`} onClick={() => { if (window.confirm('Delete this comment?')) run(deleteComment(c.id)) }}>Delete</button>}
              </div>
              <p className="mt-1 whitespace-pre-line break-words">{c.body}</p>
            </li>
          )
        })}</ul>
      )}
      <form className="grid gap-2" onSubmit={send}>
        <textarea className="input" rows={2} maxLength={MAX_COMMENT} aria-label="New comment" placeholder="Write a comment" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-ghost btn-sm justify-self-end" disabled={busy || !text.trim()}>Add comment</button>
      </form>
    </section>
  )
}
