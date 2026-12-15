import { useEffect, useMemo, useState } from 'react'
import { sb } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Modal, useToast } from './ui'

interface U { id: string; email: string; name: string; avatar: string; provider: string; created_at: string; last_sign_in_at: string | null; banned_until: string | null; invited: boolean; admin: boolean; saved: number }

async function call<T = { ok: true }>(body: object): Promise<T> {
  const { data } = await sb().auth.getSession()
  const r = await fetch('/api/admin/users', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error || 'Something went wrong.')
  return j as T
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—')
function status(u: U): { label: string; tone: string } {
  if (u.admin) return { label: 'Admin', tone: 'bg-[var(--fg)] text-[var(--bg)]' }
  if (u.banned_until && new Date(u.banned_until) > new Date()) {
    return new Date(u.banned_until).getFullYear() > new Date().getFullYear() + 50
      ? { label: 'Banned', tone: 'bg-red-500/15 text-red-500' }
      : { label: `Paused to ${new Date(u.banned_until).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, tone: 'bg-amber-500/15 text-amber-600' }
  }
  if (u.invited) return { label: 'Invited', tone: 'bg-blue-500/15 text-blue-500' }
  return { label: 'Active', tone: 'bg-green-500/15 text-green-600' }
}

export function Users() {
  const toast = useToast()
  const [users, setUsers] = useState<U[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'banned' | 'invited'>('all')
  const [invite, setInvite] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('')
  const [confirmDel, setConfirmDel] = useState<U | null>(null)

  const load = () => call<{ users: U[] }>({ action: 'list' }).then((r) => { setUsers(r.users); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])

  const act = async (u: U, action: string, extra: object = {}, done = '') => {
    setBusy(u.id)
    try { await call({ action, id: u.id, ...extra }); toast(done || 'Done'); await load() } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }
  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault(); setLink(''); setBusy('invite')
    try {
      const r = await call<{ emailed: boolean; link?: string }>({ action: 'invite', email: invite })
      if (r.emailed) toast(`Invite emailed to ${invite}`); else { setLink(r.link || ''); toast('Email limit reached — send this link yourself') }
      setInvite(''); load()
    } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }

  const shown = useMemo(() => (users ?? []).filter((u) => {
    const s = status(u).label
    if (filter === 'active' && s !== 'Active') return false
    if (filter === 'paused' && !s.startsWith('Paused')) return false
    if (filter === 'banned' && s !== 'Banned') return false
    if (filter === 'invited' && s !== 'Invited') return false
    const t = q.trim().toLowerCase()
    return !t || u.email.toLowerCase().includes(t) || u.name.toLowerCase().includes(t)
  }), [users, q, filter])

  if (err) return (
    <div className="tile max-w-xl rounded-2xl p-6">
      <h1 className="text-2xl font-[640] tracking-[-0.03em]">Users</h1>
      <p className="mt-2 text-red-500" role="alert">{err}</p>
      <p className="mt-2 text-sm muted">If this says the server isn’t configured, check that the secret key is set on the Worker in Cloudflare.</p>
    </div>
  )

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div>
        <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Users</h1>
        <p className="text-sm muted">Visitors who signed in to save their work. You can see who they are, never what they saved.</p>
      </div>

      <form onSubmit={sendInvite} className="tile grid gap-3 rounded-2xl p-4 sm:p-5">
        <h2 className="font-[620]">Invite someone</h2>
        <div className="flex flex-wrap gap-2">
          <input className="input min-w-0 flex-1 basis-56" type="email" required placeholder="name@example.com" value={invite} onChange={(e) => setInvite(e.target.value)} aria-label="Email to invite" />
          <button className="btn btn-primary" disabled={busy === 'invite'}>{busy === 'invite' ? 'Sending…' : 'Send invite'}</button>
        </div>
        <p className="text-xs muted">They get an email with a sign-in link. The free email service sends only a few emails an hour; if it’s busy you get a link to send yourself.</p>
        {link && (
          <div className="grid gap-2 rounded-xl bg-[var(--surface-2)] p-3">
            <p className="text-sm">Send this sign-in link by WhatsApp or email. It works once and expires in 24 hours.</p>
            <div className="flex gap-2"><input className="input !h-10 min-w-0 flex-1 text-xs" readOnly value={link} onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard.writeText(link); toast('Link copied') }}>Copy</button></div>
          </div>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <input className="input !h-10 min-w-0 flex-1 basis-48" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <select className="input !h-10 !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Show">
          <option value="all">Everyone{users ? ` (${users.length})` : ''}</option><option value="active">Active</option><option value="paused">Paused</option><option value="banned">Banned</option><option value="invited">Invited</option>
        </select>
      </div>

      {!users ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">{users.length ? 'No one matches.' : 'No one has signed up yet.'}</p> : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {shown.map((u) => {
            const st = status(u)
            const blocked = st.label === 'Banned' || st.label.startsWith('Paused')
            return (
              <li key={u.id} className={cn('tile grid gap-3 rounded-2xl p-4', busy === u.id && 'opacity-60')}>
                <div className="flex min-w-0 items-center gap-3">
                  {u.avatar ? <img src={u.avatar} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-full" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] font-[600]">{(u.name || u.email || '?')[0].toUpperCase()}</span>}
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.name || u.email}</div><div className="truncate text-sm muted">{u.name ? u.email : ''}</div></div>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-medium', st.tone)}>{st.label}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted">
                  <span>Joined {fmt(u.created_at)}</span><span>Last sign-in {fmt(u.last_sign_in_at)}</span><span>{u.saved} saved</span><span className="capitalize">{u.provider}</span>
                </div>
                {!u.admin && (
                  <div className="flex flex-wrap gap-2">
                    {blocked ? <button className="btn btn-ghost btn-sm" onClick={() => act(u, 'restore', {}, 'Access restored')}>Restore access</button> : (
                      <>
                        <select className="input !h-9 !w-auto !text-sm" value="" aria-label="Pause" onChange={(e) => e.target.value && act(u, 'pause', { duration: e.target.value }, 'Paused')}>
                          <option value="">Pause…</option><option value="1d">1 day</option><option value="7d">7 days</option><option value="30d">30 days</option>
                        </select>
                        <button className="btn btn-ghost btn-sm" onClick={() => confirm(`Ban ${u.email}? They won’t be able to sign in until you restore them.`) && act(u, 'ban', {}, 'Banned')}>Ban</button>
                      </>
                    )}
                    <button className="btn btn-ghost btn-sm !text-red-500" onClick={() => setConfirmDel(u)}>Remove</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Remove this account?">
        <p className="muted">This permanently deletes <b className="text-[var(--fg)]">{confirmDel?.email}</b> and everything they saved. They can sign up again later unless you ban them instead.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDel(null)}>Cancel</button>
          <button className="btn btn-primary btn-sm !bg-red-500 !text-white" onClick={() => { const u = confirmDel!; setConfirmDel(null); act(u, 'delete', {}, 'Account removed') }}>Remove</button>
        </div>
      </Modal>
    </div>
  )
}
