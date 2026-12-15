import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { IconGoogle, IconTrash } from '@/components/Icons'
import { authStep, rememberMe, saved, sendPasswordLink, signInWithEmail, signInWithGoogle, signOut, updateProfile, useVisitor, type SavedItem } from '@/lib/account'
import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'
import type { User } from '@supabase/supabase-js'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { TOOL_TITLES } from '@/tools/slugs'


const PHONE = /^[+()\d\s.-]{7,20}$/

function EmailSignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin')
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [need, setNeed] = useState(false)
  const [token, setToken] = useState('')
  const check = useRef<BotCheckHandle>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    if (need && !token) return setMsg({ text: 'Complete the “are you human” check first.' })
    setBusy(true)
    try {
      if (mode === 'signin') await signInWithEmail(email.trim(), password, token || undefined)
      else { await sendPasswordLink(email.trim(), token || undefined); setMsg({ ok: true, text: `If ${email.trim()} has an account, a link to choose a new password is on its way.` }) }
    } catch (err) { setMsg({ text: (err as Error).message }); check.current?.reset() } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {mode === 'signin' && <label className="field">Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
      <BotCheck ref={check} action="visitor-signin" onState={(r, t) => { setNeed(r); setToken(t) }} />
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-sm muted' : 'text-sm text-red-500'}>{msg.text}</p>}
      <button className="btn btn-ghost w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'signin' ? 'Sign in with email' : 'Email me a link'}</button>
      <button type="button" className="w-fit text-sm underline muted" onClick={() => { setMode(mode === 'signin' ? 'forgot' : 'signin'); setMsg(null) }}>{mode === 'signin' ? 'Forgot your password?' : 'Back to sign in'}</button>
    </form>
  )
}

/** Shown after an invite link (name, phone, password), a password-reset link, or when details are missing. */
function FinishSignUp({ user, step, onDone }: { user: User; step: 'invite' | 'recovery' | 'details'; onDone: () => void }) {
  const meta = user.user_metadata as { full_name?: string; name?: string; phone?: string; has_password?: boolean }
  const [name, setName] = useState(meta.full_name || meta.name || '')
  const [phone, setPhone] = useState(meta.phone || '')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  // Email accounts (invited people) also need a password to sign in again; Google accounts don't
  const needPassword = step !== 'details' || (user.app_metadata?.provider === 'email' && !meta.has_password)
  const needDetails = step !== 'recovery'
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    if (needDetails && name.trim().length < 2) return setErr('Enter your name.')
    if (needDetails && !PHONE.test(phone.trim())) return setErr('Enter a valid phone number.')
    if (needPassword && password.length < 8) return setErr('Choose a password of at least 8 characters.')
    setBusy(true)
    try {
      await updateProfile({ ...(needDetails ? { name: name.trim(), phone: phone.trim() } : {}), ...(needPassword ? { password } : {}) })
      authStep.clear(); onDone()
    } catch (e2) { setErr((e2 as Error).message) } finally { setBusy(false) }
  }
  const title = step === 'invite' ? 'Finish creating your account' : step === 'recovery' ? 'Choose a new password' : 'Add your details'
  return (
    <>
      <PageHeader title={title} lede={step === 'recovery' ? 'Enter a new password for your account.' : `You’re signed in as ${user.email}. Add your details to finish.`} />
      <section className="wrap max-w-xl pb-24">
        <form onSubmit={submit} className="tile grid gap-4 rounded-[24px] p-6 sm:p-8">
          {needDetails && <label className="field">Full name<input className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>}
          {needDetails && <label className="field">Phone number<input className="input" type="tel" autoComplete="tel" required placeholder="(732) 555-0123" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /></label>}
          {needPassword && <label className="field">{step === 'recovery' ? 'New password' : 'Choose a password'}<input className="input" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /><span className="text-xs muted">At least 8 characters. You’ll use it with your email to sign in.</span></label>}
          {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : step === 'recovery' ? 'Save password' : 'Create my account'}</button>
          <p className="text-xs muted">Only you and the site owner can see your name and phone number. <Link to="/privacy" className="underline">Privacy</Link></p>
        </form>
      </section>
    </>
  )
}

export default function Account() {
  const { bundle } = useSite()
  const { ready, user } = useVisitor()
  const nav = useNavigate()
  const [items, setItems] = useState<Omit<SavedItem, 'data'>[] | null>(null)
  const [msg, setMsg] = useState('')
  const [remember, setRemember] = useState(rememberMe.get())
  // Read after sign-in finishes: the email link is processed when the sign-in client starts
  const [stepDone, setStepDone] = useState(false)
  const step = ready && !stepDone ? authStep.get() : null
  const [linkErr, setLinkErr] = useState<string | null>(null)
  useEffect(() => { if (ready) setLinkErr(authStep.error()) }, [ready])
  useMeta('My account', 'Your saved countdowns, cards and lists.')
  const refresh = () => saved.list().then(setItems).catch((e) => setMsg(e.message))
  useEffect(() => { if (user) refresh() }, [user?.id])
  useEffect(() => { const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m); return () => m.remove() }, [])

  if (!ready) return <div className="grid h-[70vh] place-items-center muted">Loading…</div>

  if (!user) return (
    <>
      <PageHeader title="Your account" lede="Sign in to save what you make in the tools and open it again on any phone or computer." />
      <section className="wrap max-w-xl pb-24">
        <div className="tile grid gap-4 rounded-[24px] p-6 sm:p-8">
          {linkErr && <p role="alert" className="text-sm text-red-500">{linkErr}</p>}
          {bundle.settings.accounts_enabled && <>
            <button className="btn btn-primary w-full" onClick={() => signInWithGoogle().catch((e) => setMsg(e.message))}><IconGoogle />Continue with Google</button>
            {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
            <div className="flex items-center gap-3 text-xs muted"><span className="h-px flex-1 bg-[var(--line)]" />or<span className="h-px flex-1 bg-[var(--line)]" /></div>
          </>}
          <EmailSignIn />
          <p className="text-sm muted">Only you can see what you save. You don’t need an account to use any tool. <Link to="/privacy" className="underline">Privacy</Link></p>
        </div>
      </section>
    </>
  )

  const meta = user.user_metadata as { full_name?: string; name?: string; avatar_url?: string; phone?: string }
  if (step === 'invite' || step === 'recovery') return <FinishSignUp user={user} step={step} onDone={() => setStepDone(true)} />
  const noPassword = user.app_metadata?.provider === 'email' && !(meta as { has_password?: boolean }).has_password
  if (!(meta.full_name || meta.name) || !meta.phone || noPassword) return <FinishSignUp user={user} step="details" onDone={() => location.reload()} />
  const groups = new Map<string, Omit<SavedItem, 'data'>[]>()
  items?.forEach((it) => groups.set(it.tool, [...(groups.get(it.tool) ?? []), it]))
  const title = (slug: string) => (TOOL_TITLES as Record<string, string>)[slug] ?? slug

  return (
    <>
      <PageHeader title="Your account" lede="Everything you’ve saved from the tools. Only you can see it." />
      <section className="wrap grid max-w-3xl gap-6 pb-24">
        <div className="tile flex flex-wrap items-center gap-4 rounded-[24px] p-5">
          {meta.avatar_url ? <img src={meta.avatar_url} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-full" /> : null}
          <div className="min-w-0 flex-1"><div className="truncate font-[600]">{meta.full_name || meta.name || 'Signed in'}</div><div className="truncate text-sm muted">{user.email}{meta.phone ? ` · ${meta.phone}` : ''}</div></div>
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
