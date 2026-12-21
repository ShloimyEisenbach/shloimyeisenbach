import { useEffect, useState } from 'react'
import { cn, formatDate } from '@/lib/utils'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { confirmDelete, useToast } from './ui'

interface Msg { id: string; name: string; email: string; topic: string; message: string; status: 'new' | 'read' | 'archived'; created_at: string }

export function Inbox() {
  const toast = useToast()
  const [items, setItems] = useState<Msg[] | null>(null)
  const [view, setView] = useState<'inbox' | 'archived'>('inbox')
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { must(db().from('contact_messages').select('*').order('created_at', { ascending: false }).limit(500)).then((d) => setItems(d as Msg[])).catch((e) => toast(e.message, 'error')) }, [])
  const setStatus = async (m: Msg, status: Msg['status']) => {
    setItems((x) => x!.map((y) => (y.id === m.id ? { ...y, status } : y)))
    await must(db().from('contact_messages').update({ status }).eq('id', m.id)).catch((e) => toast(e.message, 'error'))
  }
  const remove = async (m: Msg) => { if (!confirmDelete('this message')) return; await must(db().from('contact_messages').delete().eq('id', m.id)); setItems((x) => x!.filter((y) => y.id !== m.id)) }
  const list = (items || []).filter((m) => (view === 'archived' ? m.status === 'archived' : m.status !== 'archived'))
  return (
    <div>
      <h1 className="text-3xl font-[640] tracking-[-0.04em]">Inbox</h1>
      <p className="muted">Messages from the contact form. Reply opens your own email app — no paid email service needed.</p>
      <div className="mt-5 flex gap-2"><button className="chip" aria-pressed={view === 'inbox'} onClick={() => setView('inbox')}>Inbox</button><button className="chip" aria-pressed={view === 'archived'} onClick={() => setView('archived')}>Archived</button></div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-2">
        {!items ? <p className="muted">Loading…</p> : !list.length ? <p className="tile rounded-2xl p-10 text-center muted">{view === 'inbox' ? 'No messages. When someone uses the contact form, it shows up here.' : 'Nothing archived.'}</p> : list.map((m) => (
          <div key={m.id} className="tile rounded-2xl">
            <button className="flex w-full items-center gap-3 px-4 py-4 text-left sm:gap-4 sm:px-5" onClick={() => { setOpen(open === m.id ? null : m.id); if (m.status === 'new') setStatus(m, 'read') }} aria-expanded={open === m.id}>
              <span className={cn('h-2 w-2 shrink-0 rounded-full', m.status === 'new' ? 'bg-[var(--fg)]' : 'bg-transparent')} aria-label={m.status === 'new' ? 'Unread' : undefined} />
              <span className="min-w-0 flex-1"><span className={cn('block truncate', m.status === 'new' && 'font-[620]')}>{m.name} <span className="font-normal muted">· {m.topic}</span></span><span className="block truncate text-sm muted">{m.message}</span></span>
              <span className="shrink-0 text-sm muted">{formatDate(m.created_at, { month: 'short', day: 'numeric' })}</span>
            </button>
            {open === m.id && (
              <div className="border-t hairline px-5 py-4">
                <p className="text-sm muted">{m.email} · {formatDate(m.created_at, { dateStyle: 'full', timeStyle: 'short' } as Intl.DateTimeFormatOptions)}</p>
                <p className="mt-3 whitespace-pre-wrap">{m.message}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a className="btn btn-primary btn-sm" href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: your message')}&body=${encodeURIComponent(`\n\n> ${m.message.split('\n').join('\n> ')}`)}`}>Reply by email</a>
                  <button className="btn btn-ghost btn-sm" onClick={() => setStatus(m, m.status === 'archived' ? 'read' : 'archived')}>{m.status === 'archived' ? 'Move to inbox' : 'Archive'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setStatus(m, 'new')}>Mark unread</button>
                  <button className="btn-icon" onClick={() => remove(m)} aria-label="Delete message"><IconTrash /></button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
