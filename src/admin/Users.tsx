import { useEffect, useMemo, useState } from 'react'
import { sb } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Modal, useToast } from './ui'
import { ACTION, DEVICE, ago, countryName, flag, pageName } from './Visitors'

interface Presence { user_id: string; last_seen: string; city: string | null; region: string | null; country: string | null; device: string | null; live: boolean; page: string | null }
interface Ev { at: string; kind: string; path: string | null; label: string | null }
interface Activity { visits: number; pages: number; actions: number; tools: { what: string; n: number }[]; recent: { id: string; started_at: string; last_seen: string; city: string | null; region: string | null; country: string | null; device: string | null; browser: string | null; os: string | null; source: string | null; events: Ev[] }[] }

function ActivityView({ u, onClose }: { u: U; onClose: () => void }) {
  const [a, setA] = useState<Activity | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    const load = () => sb().rpc('admin_user_activity', { p_user: u.id }).then(({ data, error }) => (error ? setErr(error.message) : setA(data as Activity)))
    load(); const t = setInterval(load, 20000); return () => clearInterval(t)
  }, [u.id])
  const live = a?.recent[0] && Date.now() - new Date(a.recent[0].last_seen).getTime() < 5 * 60_000
  const now = a?.recent[0]?.events.filter((e) => e.kind === 'page').at(-1)
  return (
    <Modal open onClose={onClose} title={u.name || u.email} wide>
      {err ? <p className="text-red-500">{/admin_user_activity/.test(err) ? 'Run 0008_user_activity.sql in Supabase to see activity.' : err}</p> : !a ? <p className="muted">Loading…</p> : (
        <div className="grid gap-5">
          <div className={cn('rounded-2xl p-4', live ? 'bg-green-500/10' : 'bg-[var(--surface-2)]')}>
            {live ? <p className="font-medium text-green-600">● On the site now{now ? ` — ${pageName(now.path)}` : ''}</p> : <p className="font-medium">{a.recent[0] ? `Last seen ${ago(a.recent[0].last_seen)}` : 'No activity recorded yet'}</p>}
            {a.recent[0] && <p className="mt-1 text-sm muted">{flag(a.recent[0].country)} {[a.recent[0].city, a.recent[0].region, a.recent[0].country && countryName(a.recent[0].country)].filter(Boolean).join(', ') || 'Unknown location'} · {DEVICE[a.recent[0].device ?? ''] ?? 'Device'} · {a.recent[0].browser} on {a.recent[0].os}</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {([['Visits', a.visits], ['Pages', a.pages], ['Actions', a.actions]] as const).map(([l, n]) => <div key={l} className="rounded-2xl bg-[var(--surface-2)] p-3"><div className="text-2xl font-[650] tabular-nums">{n}</div><div className="text-xs muted">{l}</div></div>)}
          </div>
          {a.tools.length > 0 && <div><h3 className="mb-2 text-sm font-[600]">Tools used</h3><div className="flex flex-wrap gap-2">{a.tools.map((t) => <span key={t.what} className="chip !h-8 !text-[var(--fg)]">{t.what} · {t.n}</span>)}</div></div>}
          <div>
            <h3 className="mb-2 text-sm font-[600]">Recent visits</h3>
            <div className="grid gap-3">
              {a.recent.map((v) => (
                <div key={v.id} className="rounded-2xl border hairline p-3">
                  <div className="text-sm font-medium">{new Date(v.started_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {flag(v.country)} {v.city || 'Unknown'} · from {v.source || 'Direct'}</div>
                  <ol className="mt-2 grid gap-1 border-l hairline pl-3">
                    {v.events.map((e, i) => <li key={i} className="text-sm"><span className="mr-2 text-xs tabular-nums muted">{new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>{e.kind === 'page' ? pageName(e.path) : <><b className="font-[600]">{ACTION[e.kind] ?? e.kind}</b>{e.label ? `: ${e.label}` : ''}</>}</li>)}
                  </ol>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs muted">Activity is recorded only while they’re signed in, and never includes what they typed or saved.</p>
        </div>
      )}
    </Modal>
  )
}

interface U { id: string; email: string; name: string; phone?: string; avatar: string; provider: string; created_at: string; last_sign_in_at: string | null; banned_until: string | null; invited: boolean; admin: boolean; saved: number }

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
  const [viewing, setViewing] = useState<U | null>(null)
  const [presence, setPresence] = useState<Map<string, Presence>>(new Map())
  useEffect(() => {
    const load = () => sb().rpc('admin_user_presence').then(({ data }) => { if (Array.isArray(data)) setPresence(new Map((data as Presence[]).map((p) => [p.user_id, p]))) })
    load(); const t = setInterval(load, 30000); return () => clearInterval(t)
  }, [])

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
    return !t || u.email.toLowerCase().includes(t) || u.name.toLowerCase().includes(t) || (u.phone ?? '').replace(/\D/g, '').includes(t.replace(/\D/g, '') || '§')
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
        <input className="input !h-10 min-w-0 flex-1 basis-48" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <select className="input !h-10 !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Show">
          <option value="all">Everyone{users ? ` (${users.length})` : ''}</option><option value="active">Active</option><option value="paused">Paused</option><option value="banned">Banned</option><option value="invited">Invited</option>
        </select>
      </div>

      {!users ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">{users.length ? 'No one matches.' : 'No one has signed up yet.'}</p> : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {shown.map((u) => {
            const st = status(u)
            const pr = presence.get(u.id)
            const blocked = st.label === 'Banned' || st.label.startsWith('Paused')
            return (
              <li key={u.id} className={cn('tile grid gap-3 rounded-2xl p-4', busy === u.id && 'opacity-60')}>
                <div className="flex min-w-0 items-center gap-3">
                  {u.avatar ? <img src={u.avatar} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-full" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] font-[600]">{(u.name || u.email || '?')[0].toUpperCase()}</span>}
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.name || u.email}</div><div className="truncate text-sm muted">{u.name ? u.email : ''}{u.phone ? <> · <a className="underline" href={`tel:${u.phone.replace(/[^\d+]/g, '')}`}>{u.phone}</a></> : ''}</div></div>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-medium', st.tone)}>{st.label}</span>
                </div>
                {pr && (
                  <p className={cn('text-sm', pr.live ? 'font-medium text-green-600' : 'muted')}>
                    {pr.live ? `● Here now${pr.page ? ` — ${pageName(pr.page)}` : ''}` : `Last seen ${ago(pr.last_seen)}`} · {flag(pr.country)} {[pr.city, pr.region].filter(Boolean).join(', ') || 'Unknown location'}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted">
                  <span>Joined {fmt(u.created_at)}</span><span>Last sign-in {fmt(u.last_sign_in_at)}</span><span>{u.saved} saved</span><span className="capitalize">{u.provider}</span>
                </div>
                {!u.admin && (
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-primary btn-sm" onClick={() => setViewing(u)}>Activity</button>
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

      {viewing && <ActivityView u={viewing} onClose={() => setViewing(null)} />}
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
