import { confirmDialog } from '@/lib/confirm'
import { PasswordField } from '@/components/PasswordField'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { IconGoogle, IconTrash } from '@/components/Icons'
import { accountReady, authStep, missingDetails, rememberMe, saved, sendPasswordLink, signInWithEmail, signInWithGoogle, signUpWithEmail, resendConfirmation, signOut, updateProfile, needsLoginCode, verifyLoginCode, useVisitor, type SavedItem } from '@/lib/account'
import { GoogleButton } from '@/components/GoogleButton'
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
  const [unconfirmed, setUnconfirmed] = useState(false)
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
    } catch (err) {
      const m = (err as Error).message
      if (m === 'NOT_CONFIRMED') { setUnconfirmed(true); setMsg({ text: `Please confirm your email first. Tap the link we sent to ${email.trim()} (check spam too).` }) }
      else setMsg({ text: m })
      check.current?.reset()
    } finally { setBusy(false) }
  }
  const resend = async () => {
    setBusy(true)
    try { await resendConfirmation(email.trim(), token || undefined); setUnconfirmed(false); setMsg({ ok: true, text: `We sent a new confirmation link to ${email.trim()}.` }) }
    catch (err) { setMsg({ text: (err as Error).message }) } finally { setBusy(false); check.current?.reset() }
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {mode === 'signin' && <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      <BotCheck ref={check} action="visitor-signin" onState={(r, t) => { setNeed(r); setToken(t) }} />
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-sm muted' : 'text-sm text-red-500'}>{msg.text}</p>}
      {unconfirmed && <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={resend}>Resend confirmation email</button>}
      <button className="btn btn-ghost w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'signin' ? 'Sign in with email' : 'Email me a link'}</button>
      <button type="button" className="w-fit py-2 text-sm underline muted" onClick={() => { setMode(mode === 'signin' ? 'forgot' : 'signin'); setMsg(null) }}>{mode === 'signin' ? 'Forgot your password?' : 'Back to sign in'}</button>
    </form>
  )
}

function CreateAccount() {
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [need, setNeed] = useState(false)
  const [token, setToken] = useState('')
  const check = useRef<BotCheckHandle>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null)
    if (f.name.trim().length < 2) return setMsg({ text: 'Enter your name.' })
    if (!PHONE.test(f.phone.trim())) return setMsg({ text: 'Enter a valid phone number.' })
    if (f.password.length < 8) return setMsg({ text: 'Choose a password of at least 8 characters.' })
    if (need && !token) return setMsg({ text: 'Complete the “are you human” check first.' })
    setBusy(true)
    try {
      const r = await signUpWithEmail({ email: f.email.trim(), password: f.password, name: f.name.trim(), phone: f.phone.trim(), captchaToken: token || undefined })
      if (!r.confirmed) setMsg({ ok: true, text: `Almost done! We emailed ${f.email.trim()}. Tap the link in that email to confirm your account, then you’re signed in. Didn’t get it? Check spam, or sign in later and we’ll offer to send it again.` })
    } catch (err) { setMsg({ text: (err as Error).message }); check.current?.reset() } finally { setBusy(false) }
  }
  if (msg?.ok) return <p role="status" className="rounded-2xl bg-green-500/10 p-4 text-[15px]">{msg.text}</p>
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="field">Full name<input className="input" autoComplete="name" required value={f.name} onChange={set('name')} maxLength={80} /></label>
      <label className="field">Phone number<input className="input" type="tel" autoComplete="tel" required placeholder="(732) 555-0123" value={f.phone} onChange={set('phone')} maxLength={20} /></label>
      <label className="field">Email<input className="input" type="email" autoComplete="email" required value={f.email} onChange={set('email')} /></label>
      <PasswordField label="Password" autoComplete="new-password" minLength={8} value={f.password} onChange={set('password')} hint="At least 8 characters." />
      <BotCheck ref={check} action="visitor-signup" onState={(r, t) => { setNeed(r); setToken(t) }} />
      {msg && <p role="alert" className="text-sm text-red-500">{msg.text}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
    </form>
  )
}

/** Shown after an invite link (name, phone, password), a password-reset link, or when details are missing. */
function FinishSignUp({ user, step, onDone }: { user: User; step: 'invite' | 'recovery' | 'details'; onDone: () => void }) {
  const meta = user.user_metadata as { full_name?: string; name?: string; phone?: string }
  const [name, setName] = useState(meta.full_name || meta.name || '')
  const [phone, setPhone] = useState(meta.phone || '')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [needCode, setNeedCode] = useState(false)
  useEffect(() => { if (step !== 'details') needsLoginCode().then(setNeedCode).catch(() => {}) }, [step])
  // Fixed when the form opens, so a field doesn't vanish while it is being saved
  const [missing] = useState(() => missingDetails(user))
  const needPassword = step !== 'details' || missing.password
  const needName = step === 'invite' || (step === 'details' && missing.name)
  const needPhone = step === 'invite' || (step === 'details' && missing.phone)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    if (needName && name.trim().length < 2) return setErr('Enter your name.')
    if (needPhone && !PHONE.test(phone.trim())) return setErr('Enter a valid phone number.')
    if (needPassword && password.length < 8) return setErr('Choose a password of at least 8 characters.')
    if (needPassword && password !== again) return setErr('The two passwords don’t match. Type the same password in both boxes.')
    if (needCode && !/^\d{6}$/.test(code.trim())) return setErr('Enter the 6-digit code from your authenticator app.')
    setBusy(true)
    try {
      if (needCode) { await verifyLoginCode(code.trim()); setNeedCode(false); setCode('') }
      await updateProfile({ ...(needName ? { name: name.trim() } : {}), ...(needPhone ? { phone: phone.trim() } : {}), ...(needPassword ? { password } : {}) })
      authStep.clear(); onDone()
    } catch (e2) {
      const m = (e2 as Error).message
      if (m === 'NEED_CODE') { setNeedCode(true); setErr('This account has a login code. Enter the 6-digit code from your authenticator app, then save again.') }
      else setErr(m)
    } finally { setBusy(false) }
  }
  const title = step === 'invite' ? 'Finish creating your account' : step === 'recovery' ? 'Choose a new password' : 'One last step'
  return (
    <>
      <PageHeader title={title} lede={step === 'recovery' ? 'Enter a new password for your account.' : step === 'details' && missing.password ? `You’re signed in as ${user.email}. Next time you can sign in with this email and your password, or with Google.` : `You’re signed in as ${user.email}. Add your details to finish.`} />
      <section className="wrap max-w-xl pb-24">
        <form onSubmit={submit} className="tile grid gap-4 rounded-[24px] p-6 sm:p-8">
          {needName && <label className="field">Full name<input className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>}
          {needPhone && <label className="field">Phone number<input className="input" type="tel" autoComplete="tel" required placeholder="(732) 555-0123" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /></label>}
          {needPassword && <PasswordField label={step === 'recovery' ? 'New password' : 'Choose a password'} autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters. You’ll use it with your email to sign in." />}
          {needPassword && <PasswordField label="Confirm password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} />}
          {needCode && <label className="field">Login code<input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /><span className="text-xs muted">The 6-digit code from your authenticator app.</span></label>}
          {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : step === 'recovery' ? 'Save password' : step === 'invite' ? 'Create my account' : 'Finish'}</button>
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
  const [mode, setMode] = useState<'signin' | 'create'>('signin')
  const [params] = useSearchParams()
  const next = params.get('next')
  // Came here to comment or review: go back once signed in with details complete
  useEffect(() => {
    if (!user || !next || !/^\/(?!\/)/.test(next)) return
    if (accountReady(user) && !authStep.get()) nav(next, { replace: true })
  }, [user, next])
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
      <PageHeader title="Sign in" lede="Sign in or create a free account to comment, review tools and save what you make in the tools." />
      <section className="wrap max-w-xl pb-24">
        <div className="tile grid gap-4 rounded-[24px] p-6 sm:p-8">
          {linkErr && <p role="alert" className="text-sm text-red-500">{linkErr}</p>}
          {bundle.settings.accounts_enabled && <>
            <GoogleButton onError={setMsg} />
            {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
            <div className="flex items-center gap-3 text-xs muted"><span className="h-px flex-1 bg-[var(--line)]" />or<span className="h-px flex-1 bg-[var(--line)]" /></div>
          </>}
          <div className="grid grid-cols-2 rounded-full bg-[var(--surface-2)] p-1 text-sm" role="tablist">
            {(['signin', 'create'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-full py-2 font-medium transition ${mode === m ? 'bg-[var(--bg)] shadow-sm' : 'muted'}`}>{m === 'signin' ? 'Sign in' : 'Create account'}</button>)}
          </div>
          {mode === 'signin' ? <EmailSignIn /> : <CreateAccount />}
          <p className="text-sm muted">Only you can see what you save. You don’t need an account to use any tool. <Link to="/privacy" className="underline">Privacy</Link></p>
        </div>
      </section>
    </>
  )

  const meta = user.user_metadata as { full_name?: string; name?: string; avatar_url?: string; phone?: string }
  if (step === 'invite' || step === 'recovery') return <FinishSignUp key={step} user={user} step={step} onDone={() => setStepDone(true)} />
  if (!accountReady(user)) return <FinishSignUp key="details" user={user} step="details" onDone={() => location.reload()} />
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
                  <button className="btn-icon" aria-label={`Delete ${it.name}`} onClick={async () => { if (await confirmDialog({ title: `Delete “${it.name}”?`, body: 'It will be removed from your account. This can’t be undone.', action: 'Delete' })) { await saved.remove(it.id).catch((e) => setMsg(e.message)); refresh() } }}><IconTrash width={16} /></button>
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
            if (!await confirmDialog({ title: 'Delete your account?', body: 'Your account and everything you saved will be deleted. This can’t be undone.', action: 'Delete my account' })) return
            try { await saved.deleteAccount(); setItems(null); setMsg('Your account and everything you saved were deleted.') } catch (e) { setMsg((e as Error).message) }
          }}>Delete my account</button>
        </div>
      </section>
    </>
  )
}
