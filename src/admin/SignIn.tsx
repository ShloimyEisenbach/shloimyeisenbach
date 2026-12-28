import { useEffect, useRef, useState } from 'react'
import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'
import { sb } from '@/lib/supabase'

/** Asks for the 6-digit code when this account has an authenticator app. */
export function CodeStep() {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const { data } = await sb().auth.mfa.listFactors()
    const f = data?.totp.find((x) => x.status === 'verified')
    if (!f) { setBusy(false); return setErr('No authenticator found. Sign out and try again.') }
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: f.id, code })
    setBusy(false)
    if (error) { setErr('That code didn’t match. Try the newest code in your app.'); setCode('') }
  }
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm">
        <div className="display chrome-text text-5xl">Code</div>
        <p className="mt-2 muted">Enter the 6-digit code from your authenticator app.</p>
        <input className="input mt-8 text-center font-mono text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="6-digit code" />
        {err && <p role="alert" className="mt-3 text-sm text-red-500">{err}</p>}
        <button className="btn btn-primary mt-4 w-full" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
        <button type="button" className="mt-3 w-full text-sm underline muted" onClick={() => sb().auth.signOut()}>Sign out</button>
      </form>
    </div>
  )
}

/** `onForgot` sends a link to choose a new password; without it, the form has no "Forgot your password?". */
export function Login({ title, lede, onForgot }: { title: string; lede: string; onForgot?: (email: string, captchaToken?: string) => Promise<void> }) {
  const [captcha, setCaptcha] = useState('')
  const [needCheck, setNeedCheck] = useState(false)
  const check = useRef<BotCheckHandle>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState(() => { try { if (sessionStorage.getItem('se:admin-expired')) return 'Your sign-in ended (for example after a password change). Sign in again.' } catch { /* */ } return '' })
  useEffect(() => { try { sessionStorage.removeItem('se:admin-expired') } catch { /* */ } }, [])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [attempts, setAttempts] = useState(0)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (attempts >= 5) { setErr('Too many attempts. Wait a minute and try again.'); setTimeout(() => setAttempts(0), 60000); return }
    if (needCheck && !captcha) { setErr('Complete the “are you human” check first.'); return }
    setBusy(true); setErr('')
    const { error } = await sb().auth.signInWithPassword({ email, password, options: captcha ? { captchaToken: captcha } : undefined })
    setBusy(false)
    if (error) { setAttempts((a) => a + 1); setErr(/captcha/i.test(error.message) ? 'The “are you human” check failed. Try again.' : 'Email or password is incorrect.'); check.current?.reset() }
  }
  const forgot = async () => {
    setNote(''); setErr('')
    if (!email.trim()) return setErr('Enter your email above first.')
    if (needCheck && !captcha) return setErr('Complete the “are you human” check first.')
    setBusy(true)
    try { await onForgot!(email.trim(), captcha || undefined); setNote(`If ${email.trim()} has an account, a link to choose a new password is on its way.`) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false); check.current?.reset() }
  }
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm">
        <div className="display chrome-text text-5xl">{title}</div>
        <p className="mt-2 muted">{lede}</p>
        <div className="mt-8 grid gap-4">
          <label className="field">Email<input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="field">Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <BotCheck ref={check} action="admin-login" onState={(req, t) => { setNeedCheck(req); setCaptcha(t) }} />
          {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</button>
          {note && <p role="status" className="text-sm muted">{note}</p>}
          {onForgot && <button type="button" className="w-fit py-2 text-sm underline muted" onClick={forgot} disabled={busy}>Forgot your password?</button>}
        </div>
      </form>
    </div>
  )
}
