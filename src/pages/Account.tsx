import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { IconGoogle, IconTrash } from '@/components/Icons'
import { rememberMe, saved, signInWithGoogle, signOut, useVisitor, type SavedItem } from '@/lib/account'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { TOOL_TITLES } from '@/tools/slugs'
import NotFound from './NotFound'

export default function Account() {
  const { bundle } = useSite()
  const { ready, user } = useVisitor()
  const nav = useNavigate()
  const [items, setItems] = useState<Omit<SavedItem, 'data'>[] | null>(null)
  const [msg, setMsg] = useState('')
  const [remember, setRemember] = useState(rememberMe.get())
  useMeta('My account', 'Your saved countdowns, cards and lists.')
  const refresh = () => saved.list().then(setItems).catch((e) => setMsg(e.message))
  useEffect(() => { if (user) refresh() }, [user?.id])
  useEffect(() => { const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m); return () => m.remove() }, [])

  if (!bundle.settings.accounts_enabled) return <NotFound />
  if (!ready) return <div className="grid h-[70vh] place-items-center muted">Loading…</div>

  if (!user) return (
    <>
      <PageHeader title="Your account" lede="Sign in to save what you make in the tools and open it again on any phone or computer." />
      <section className="wrap max-w-xl pb-24">
        <div className="tile grid gap-4 rounded-[24px] p-6 sm:p-8">
          <button className="btn btn-primary w-full" onClick={() => signInWithGoogle().catch((e) => setMsg(e.message))}><IconGoogle />Continue with Google</button>
          {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
          <p className="text-sm muted">Only you can see what you save. You don’t need an account to use any tool. <Link to="/privacy" className="underline">Privacy</Link></p>
        </div>
      </section>
    </>
  )

  const meta = user.user_metadata as { full_name?: string; name?: string; avatar_url?: string }
  const groups = new Map<string, Omit<SavedItem, 'data'>[]>()
  items?.forEach((it) => groups.set(it.tool, [...(groups.get(it.tool) ?? []), it]))
  const title = (slug: string) => (TOOL_TITLES as Record<string, string>)[slug] ?? slug

  return (
    <>
      <PageHeader title="Your account" lede="Everything you’ve saved from the tools. Only you can see it." />
      <section className="wrap grid max-w-3xl gap-6 pb-24">
        <div className="tile flex flex-wrap items-center gap-4 rounded-[24px] p-5">
          {meta.avatar_url ? <img src={meta.avatar_url} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-full" /> : null}
          <div className="min-w-0 flex-1"><div className="truncate font-[600]">{meta.full_name || meta.name || 'Signed in'}</div><div className="truncate text-sm muted">{user.email}</div></div>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await signOut(); setItems(null) }}>Sign out</button>
        </div>

        {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
        {items && items.length === 0 && (
          <div className="tile rounded-[24px] p-8 text-center"><p className="muted">Nothing saved yet. Open a tool, make something and press Save.</p><Link to="/tools" className="btn btn-primary btn-sm mt-4">Open the tools</Link></div>
        )}
        {[...groups].map(([slug, list]) => (
          <div key={slug}>
            <h2 className="mb-2 text-lg font-[620]">{title(slug)}</h2>
            <ul className="tile divide-y divide-[var(--line)] rounded-2xl">
              {list.map((it) => (
                <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                  <button className="min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left hover:bg-[var(--surface-2)]" onClick={() => nav(`/tools/${slug}?open=${it.id}`)}>
                    {it.name}<span className="ml-2 text-xs muted">{new Date(it.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={async () => { const n = prompt('New name', it.name); if (n && n.trim()) { await saved.rename(it.id, n.trim()).catch((e) => setMsg(e.message)); refresh() } }}>Rename</button>
                  <button className="btn-icon" aria-label={`Delete ${it.name}`} onClick={async () => { if (confirm(`Delete “${it.name}”?`)) { await saved.remove(it.id).catch((e) => setMsg(e.message)); refresh() } }}><IconTrash width={16} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="tile grid gap-3 rounded-[24px] p-5 text-sm">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={remember} onChange={(e) => { rememberMe.set(e.target.checked); setRemember(e.target.checked) }} />
            <span><b className="font-[600]">Keep me signed in on this device</b><span className="block muted">Leave this off on shared phones and computers. When it’s off, you’re signed out as soon as you close this tab.</span></span>
          </label>
          <button className="w-fit text-red-500 underline" onClick={async () => {
            if (!confirm('Delete your account and everything you saved? This can’t be undone.')) return
            try { await saved.deleteAccount(); setItems(null); setMsg('Your account and everything you saved were deleted.') } catch (e) { setMsg((e as Error).message) }
          }}>Delete my account</button>
        </div>
      </section>
    </>
  )
}
