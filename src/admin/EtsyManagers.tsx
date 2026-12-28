import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { db } from './api'
import { Toggle, useToast } from './ui'

interface Manager { user_id: string; email: string; can_edit: boolean; added_at: string; /** null: not known until migration 0020 has been run */ login_code: boolean | null }

async function call<T>(body: object): Promise<T> {
  const { data } = await db().auth.getSession()
  const r = await fetch('/api/admin/etsy-managers', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify(body) })
  const j = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(j.error || 'Couldn’t reach the server.')
  return j
}

/** Who may open the Etsy dashboard besides the owner, and whether they may change listings. */
export function EtsyManagers() {
  const toast = useToast()
  const [s, setS] = useState<{ address: string; managers: Manager[] } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [canEdit, setCanEdit] = useState(false)
  const [link, setLink] = useState<{ email: string; url: string } | null>(null)

  const load = useCallback(() => call<{ address: string; managers: Manager[] }>({ action: 'list' }).then((r) => { setS(r); setErr('') }).catch((e: Error) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])

  const run = async (body: object, done: string) => {
    setBusy(true)
    try { await call(body); toast(done) } catch (e) { toast((e as Error).message, 'error') }
    await load(); setBusy(false)
  }
  const invite = async (e: FormEvent) => {
    e.preventDefault(); setLink(null); setBusy(true)
    try {
      const r = await call<{ emailed: boolean; link?: string }>({ action: 'invite', email, can_edit: canEdit })
      if (r.emailed) toast(`Invite emailed to ${email}`); else setLink({ email, url: r.link || '' })
      setEmail(''); setCanEdit(false)
    } catch (e2) { toast((e2 as Error).message, 'error') }
    await load(); setBusy(false)
  }

  return (
    <section id="etsy-managers" className="tile grid gap-4 rounded-2xl p-5">
      <div>
        <h2 className="text-lg font-[620]">Etsy managers</h2>
        <p className="mt-1 text-sm muted">People you invite here can open the Etsy dashboard{s && <> at <a className="underline" href={s.address} target="_blank" rel="noreferrer">{s.address.replace('https://', '')}</a></>}, and nothing else in this admin. Only you can add or remove them.</p>
      </div>
      {err ? <p role="alert" className="text-sm text-red-500">{err} <button className="underline" onClick={load}>Try again</button></p> : !s ? <p className="text-sm muted">Loading…</p> : <>
        {s.managers.length > 0 && (
          <ul className="divide-y divide-[var(--line)]">
            {s.managers.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0"><span className="block break-all font-medium">{m.email}</span>{m.login_code !== null && <span className="text-sm muted">{m.login_code ? 'Login code on' : 'Login code off. They can turn it on in the dashboard.'}</span>}</span>
                <span className="flex items-center gap-4">
                  <Toggle label="Can edit listings" checked={m.can_edit} onChange={(v) => { if (!busy) run({ action: 'set_edit', id: m.user_id, can_edit: v }, v ? `${m.email} can edit listings` : `${m.email} can only view`) }} />
                  <button className="btn btn-ghost btn-sm" disabled={busy} aria-label={`Remove ${m.email}`} onClick={() => { if (window.confirm(`Remove ${m.email}? They lose access to the Etsy dashboard right away.`)) run({ action: 'remove', id: m.user_id }, `${m.email} removed`) }}>Remove</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={invite} className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <input className="input min-w-0 flex-1 basis-56" type="email" required placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Manager’s email" />
            <button className="btn btn-primary" disabled={busy}>{busy ? 'One moment…' : 'Invite manager'}</button>
          </div>
          <Toggle label="Can edit listings (title, price and stock)" checked={canEdit} onChange={setCanEdit} />
        </form>
        {link && (
          <div className="grid gap-2 rounded-xl bg-[var(--surface-2)] p-4 text-sm">
            <p>{link.email} was added, but no email was sent (they already have an account, or the hourly email limit was reached). Send them this link yourself. It works once, and it signs in whoever opens it.</p>
            <div className="flex gap-2"><input className="input min-w-0 flex-1" readOnly value={link.url} aria-label="Sign-in link" onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(link.url).then(() => toast('Link copied'), () => toast('Couldn’t copy. Select the link and copy it.', 'error'))}>Copy</button></div>
          </div>
        )}
      </>}
    </section>
  )
}
