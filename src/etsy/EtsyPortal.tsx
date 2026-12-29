import type { Session } from '@supabase/supabase-js'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EtsyAdmin } from '@/admin/Etsy'
import { LoginCode } from '@/admin/LoginCode'
import { CodeStep, Login } from '@/admin/SignIn'
import { Modal, ToastProvider } from '@/admin/ui'
import { IconMoon, IconSun } from '@/components/Icons'
import { useMeta } from '@/lib/meta'
import { initSupabase, sb } from '@/lib/supabase'
import { useTheme } from '@/lib/theme'
import { Seg } from '@/tools/kit'

const AmazonAdmin = lazy(() => import('@/admin/Amazon').then((m) => ({ default: m.AmazonAdmin })))

/**
 * The Etsy dashboard on its own address (src/lib/etsyHost.ts), for the owner and the managers he invites.
 * It uses the admin's Supabase client, so the dashboard's db() calls work here too. The browser keeps sign-ins
 * per address, so this one is separate from the main site's. What each person may see or change is
 * decided by the database and the server, not here.
 */
type Role = 'owner' | 'editor' | 'viewer'

/** An invite, sign-in or new-password email opens this page with #access_token=…&type=…. Read once, then cleared from the address bar. */
const arrival = (() => {
  const h = new URLSearchParams(location.hash.slice(1))
  const access_token = h.get('access_token'), refresh_token = h.get('refresh_token')
  const failed = h.has('error_description')
  if (access_token || failed) history.replaceState(history.state, '', location.pathname + location.search)
  return {
    tokens: access_token && refresh_token ? { access_token, refresh_token } : null,
    newPassword: ['invite', 'signup', 'recovery'].includes(h.get('type') || ''),
    error: failed ? 'That link has expired or was already used. Sign in below, or use “Forgot your password?” to get a new link.' : '',
  }
})()

let started: Promise<boolean> | null = null
const start = () => (started ??= initSupabase().then(async (c) => {
  if (c && arrival.tokens) {
    const { error } = await c.auth.setSession(arrival.tokens)
    if (error) arrival.error = 'That link didn’t work. Sign in below, or use “Forgot your password?” to get a new link.'
  }
  return !!c
}))

const Center = ({ children }: { children: React.ReactNode }) => <div className="grid min-h-screen place-items-center px-5 text-center">{children}</div>

export default function EtsyPortal() {
  useMeta('Etsy dashboard')
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => { start().then(setOk, () => setOk(false)) }, [])
  if (ok === null) return <Center><p className="muted">Connecting…</p></Center>
  if (!ok) return <Center><p role="alert">Couldn’t reach the sign-in service. Refresh the page to try again.</p></Center>
  return <ToastProvider><Gate /></ToastProvider>
}

const forgot = async (email: string, captchaToken?: string) => {
  const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/', captchaToken })
  if (error) throw new Error(/rate|seconds/i.test(error.message) ? 'Please wait a while before asking for another email.' : error.message)
}

function Gate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [access, setAccess] = useState<{ user: string; code: boolean; role: Role | null } | null>(null)
  const [failed, setFailed] = useState(false)
  const [newPassword, setNewPassword] = useState(!!arrival.tokens && arrival.newPassword)
  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb().auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setAccess(null); return }
    let alive = true
    setFailed(false)
    const check = async () => {
      const { data: level } = await sb().auth.mfa.getAuthenticatorAssuranceLevel()
      const code = level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2'
      const { data: role, error } = code ? { data: null, error: null } : await sb().rpc('etsy_role')
      if (!alive) return
      if (error) setFailed(true)
      else setAccess({ user: session.user.id, code, role: role as Role | null })
    }
    check().catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [session])

  if (session === null) return (
    <>
      {arrival.error && <p role="alert" className="fixed inset-x-0 top-0 z-10 bg-amber-500/15 px-5 py-3 text-center text-sm">{arrival.error}</p>}
      <Login title="Etsy" lede="Sign in to the shop dashboard." onForgot={forgot} />
    </>
  )
  const signOut = <button className="btn btn-ghost mt-6" onClick={() => sb().auth.signOut({ scope: 'local' })}>Sign out</button>
  if (failed) return <Center><div><h1 className="h3">Couldn’t check your access</h1><p className="mt-2 muted">Refresh the page, or sign out and sign in again.</p>{signOut}</div></Center>
  if (!session || access?.user !== session.user.id) return <Center><p className="muted">Checking access…</p></Center>
  if (access.code) return <CodeStep />
  if (!access.role) return <Center><div><h1 className="h3">This account can’t open the Etsy dashboard</h1><p className="mt-2 muted">Signed in as {session.user.email}. Ask Shloimy to invite this email address.</p>{signOut}</div></Center>
  // Invited people arrive without a password, and need one to come back
  if (newPassword || (access.role !== 'owner' && !session.user.user_metadata?.has_password)) return <ChoosePassword email={session.user.email || ''} onDone={() => setNewPassword(false)} />
  return <Portal email={session.user.email || ''} role={access.role} />
}

function ChoosePassword({ email, onDone }: { email: string; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr('')
    if (password.length < 8) return setErr('Choose a password of at least 8 characters.')
    setBusy(true)
    const { error } = await sb().auth.updateUser({ password, data: { has_password: true } })
    setBusy(false)
    if (!error) return onDone()
    setErr(/should be different/i.test(error.message) ? 'Choose a password you haven’t used here before.' : /weak|at least/i.test(error.message) ? 'Choose a longer or less common password.' : error.message)
  }
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm">
        <h1 className="h3">Choose a password</h1>
        <p className="mt-2 muted">You’ll sign in with it and {email}.</p>
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <label className="field mt-6">New password<input className="input" type="password" autoComplete="new-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /><span className="text-xs">At least 8 characters.</span></label>
        {err && <p role="alert" className="mt-3 text-sm text-red-500">{err}</p>}
        <button className="btn btn-primary mt-4 w-full" disabled={busy}>{busy ? 'Saving…' : 'Save and open the dashboard'}</button>
      </form>
    </div>
  )
}

function Portal({ email, role }: { email: string; role: Role }) {
  const { theme, toggle } = useTheme()
  const [security, setSecurity] = useState(false)
  // The Nestl Amazon dashboard is the owner's alone; the database refuses everybody else
  const [params, setParams] = useSearchParams()
  const amazon = role === 'owner' && params.get('shop') === 'amazon'
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b hairline bg-[var(--bg)]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:px-5 md:px-10">
          <div className="min-w-0 flex-1"><div className="font-[620]">{amazon ? 'Amazon dashboard' : 'Etsy dashboard'}</div><div className="truncate text-xs muted">{email}{role === 'viewer' && ' · View only'}</div></div>
          <button className="btn-icon" onClick={toggle} aria-label="Toggle theme">{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setSecurity(true)}>Login code</button>
          <button className="btn btn-ghost btn-sm" onClick={() => sb().auth.signOut({ scope: 'local' })}>Sign out</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 pb-16 sm:px-5 md:px-10 md:py-10">
        {role === 'owner' && <div className="mb-6 w-full sm:w-80"><Seg label="Shop" value={amazon ? 'amazon' : 'etsy'} onChange={(v) => { setParams(v === 'amazon' ? { shop: 'amazon' } : {}); window.scrollTo(0, 0) }} options={[['etsy', 'Etsy'], ['amazon', 'Nestl on Amazon']]} /></div>}
        {amazon ? <Suspense fallback={<p className="muted">Loading…</p>}><AmazonAdmin /></Suspense> : <EtsyAdmin editable={role !== 'viewer'} owner={role === 'owner'} />}
      </main>
      <Modal open={security} onClose={() => setSecurity(false)} title="Protect your login">
        <div className="grid gap-4">
          <p className="text-sm muted">Add a 6-digit code from an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. A stolen password alone then can’t get in.</p>
          <LoginCode />
          <p className="text-xs muted">Lost your phone? {role === 'owner' ? 'In Supabase, open Authentication → Users, select your account and remove its MFA factor.' : 'Ask the owner to remove your login code, then set it up again.'}</p>
        </div>
      </Modal>
    </div>
  )
}
