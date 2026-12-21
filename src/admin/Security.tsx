import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { useToast } from './ui'
import { Blocked } from './Blocked'

interface Factor { id: string; friendly_name?: string; status: string; created_at: string }

/** Turn on a 6-digit code from an authenticator app for the admin login (Supabase TOTP, free). */
export function Security() {
  const toast = useToast()
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = async () => {
    const { data, error } = await sb().auth.mfa.listFactors()
    if (error) setErr(error.message); else setFactors((data?.totp ?? []) as Factor[])
  }
  useEffect(() => { load() }, [])

  const start = async () => {
    setErr(''); setBusy(true)
    // Clear any half-finished setup first
    const { data: all } = await sb().auth.mfa.listFactors()
    for (const f of (all?.all ?? []) as Factor[]) if (f.status !== 'verified') await sb().auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await sb().auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toLocaleDateString('en-US')}` })
    setBusy(false)
    if (error) return setErr(/disabled|not enabled/i.test(error.message) ? 'Turn on “TOTP (App Authenticator)” in Supabase → Authentication → Multi-Factor first.' : error.message)
    setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }
  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); if (!setup) return
    setBusy(true); setErr('')
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: setup.id, code: code.trim() })
    setBusy(false)
    if (error) return setErr('That code didn’t match. Check the app and try the newest code.')
    setSetup(null); setCode(''); toast('Login code is on'); load()
  }
  const remove = async (f: Factor) => {
    if (!confirm('Turn off the login code? Your admin will be protected by your password only.')) return
    const { error } = await sb().auth.mfa.unenroll({ factorId: f.id })
    if (error) toast(/aal2|assurance/i.test(error.message) ? 'Sign out and back in with your code, then try again.' : error.message, 'error'); else { toast('Login code turned off'); load() }
  }

  const on = factors?.some((f) => f.status === 'verified')
  return (
    <div className="grid max-w-2xl gap-6">
      <div>
        <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Security</h1>
        <p className="text-sm muted">Add a second step to your admin login: a 6-digit code from an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. A stolen password alone then can’t get in.</p>
      </div>

      <section className="tile grid gap-4 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-[620]">Login code</h2>
          <span className={on ? 'rounded-full bg-green-500/15 px-2.5 py-1 text-xs font-medium text-green-600' : 'rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium muted'}>{factors === null ? '…' : on ? 'On' : 'Off'}</span>
        </div>
        {factors?.filter((f) => f.status === 'verified').map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-3 text-sm">
            <span>{f.friendly_name || 'Authenticator app'} · added {new Date(f.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <button className="btn btn-ghost btn-sm !text-red-500" onClick={() => remove(f)}>Turn off</button>
          </div>
        ))}
        {!on && !setup && <button className="btn btn-primary w-fit" disabled={busy} onClick={start}>{busy ? 'One moment…' : 'Set up login code'}</button>}
        {setup && (
          <form onSubmit={verify} className="grid gap-4">
            <ol className="grid list-decimal gap-1 pl-5 text-sm muted">
              <li>Open your authenticator app and add an account.</li>
              <li>Scan this QR code, or type the key below.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <div className="grid place-items-center rounded-2xl bg-white p-4"><img src={setup.qr} alt="QR code for your authenticator app" className="h-48 w-48" /></div>
            <p className="break-all text-center font-mono text-xs muted">{setup.secret}</p>
            <input className="input text-center font-mono text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="6-digit code" />
            <div className="flex gap-2"><button className="btn btn-primary" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Turn on'}</button><button type="button" className="btn btn-ghost" onClick={() => setSetup(null)}>Cancel</button></div>
          </form>
        )}
        {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      </section>

      <p className="text-xs muted">Lost your phone? In Supabase, open Authentication → Users, select your account and remove its MFA factor. Then sign in with your password and set up the code again.</p>
      <Blocked />
    </div>
  )
}
