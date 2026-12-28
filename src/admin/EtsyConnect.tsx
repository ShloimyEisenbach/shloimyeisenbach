import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { db } from './api'
import { useToast } from './ui'

export interface EtsyStatus {
  configured: boolean; database_ready: boolean; connected: boolean; callback_url: string
  shop_id?: number; shop_name?: string; scopes?: string[]; connected_at?: string; needs_reconnect?: boolean
}

/** What /api/etsy/callback puts in ?etsy= when it sends the browser back here. */
const RESULT: Record<string, string> = {
  declined: 'Etsy wasn’t connected, because access was declined.',
  expired: 'That Etsy sign-in ran out or was already used. Press Connect Etsy to try again.',
  keys: 'Etsy didn’t accept the app keys. Check ETSY_KEYSTRING and ETSY_SHARED_SECRET in Cloudflare, and that the Etsy app is approved.',
  no_shop: 'That Etsy account doesn’t have a shop. Sign in to Etsy with the account that owns the shop.',
  setup: 'The database needs migration 0017_etsy_connection.sql first.',
  database: 'Couldn’t save the Etsy connection. Try again.',
  refused: 'Etsy refused the sign-in. Check that the callback URL in your Etsy app matches exactly.',
  unavailable: 'Couldn’t reach Etsy. Try again in a few minutes.',
}

async function call<T>(action: 'status' | 'connect' | 'disconnect'): Promise<T> {
  const { data } = await db().auth.getSession()
  const r = await fetch('/api/admin/etsy', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify({ action }) })
  const j = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(j.error || 'Couldn’t reach the server.')
  return j
}

export function EtsyConnect() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [s, setS] = useState<EtsyStatus | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')

  const load = useCallback(() => { setErr(''); return call<EtsyStatus>('status').then(setS).catch((e: Error) => setErr(e.message)) }, [])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    const r = params.get('etsy')
    if (!r) return
    setResult(r)
    setParams((p) => { p.delete('etsy'); return p }, { replace: true })
  }, [params, setParams])

  const connect = async () => {
    setBusy(true)
    try { window.location.assign((await call<{ url: string }>('connect')).url) } catch (e) { toast((e as Error).message, 'error'); setBusy(false) }
  }
  const disconnect = async () => {
    if (!window.confirm('Disconnect your Etsy shop? The site can’t read or edit it until you connect again.')) return
    setBusy(true)
    try { await call('disconnect'); setResult(''); await load(); toast('Etsy disconnected') } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }

  const failed = result && result !== 'connected' ? RESULT[result] ?? 'Etsy wasn’t connected. Try again.' : ''
  return (
    <section id="etsy" className="tile grid gap-3 rounded-2xl p-5">
      <div>
        <h2 className="text-lg font-[620]">Etsy shop</h2>
        <p className="mt-1 text-sm muted">Lets this private admin read your orders, listings and shop details, and edit your listings. It can’t delete listings or change orders.</p>
      </div>
      {failed && <p role="alert" className="text-sm text-red-500">{failed}</p>}
      {result === 'connected' && s?.connected && <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">Your Etsy shop is connected.</p>}
      {err ? <p role="alert" className="text-sm text-red-500">{err} <button className="underline" onClick={load}>Try again</button></p>
        : !s ? <p className="text-sm muted">Checking the connection…</p>
        : !s.configured || !s.database_ready ? (
          <div className="rounded-xl bg-[var(--surface-2)] p-4 text-sm">
            <b className="font-[600]">One-time setup</b>
            <ol className="mt-2 list-decimal space-y-1 pl-5 muted">
              {!s.database_ready && <li>In Supabase, open <b>SQL Editor</b> and run <code className="font-mono">0017_etsy_connection.sql</code>.</li>}
              {!s.configured && <>
                <li>In your Etsy app’s settings, add this callback URL exactly: <code className="break-all font-mono">{s.callback_url}</code></li>
                <li>In Cloudflare, open <b>Workers &amp; Pages</b> → <b>shloimyeisenbach</b> → <b>Settings</b> → <b>Variables and Secrets</b>. Add two <b>Secrets</b>, <code className="font-mono">ETSY_KEYSTRING</code> and <code className="font-mono">ETSY_SHARED_SECRET</code>, then <b>Deploy</b>.</li>
              </>}
              <li>Reload this page and press <b>Connect Etsy</b>.</li>
            </ol>
          </div>
        ) : s.connected ? (
          <>
            {s.needs_reconnect && <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">Etsy ended this connection. Connect again to keep your shop up to date.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 text-sm"><b className="font-[620]">{s.shop_name || `Shop ${s.shop_id}`}</b>{s.connected_at && <span className="muted"> · connected {new Date(s.connected_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>}</p>
              <div className="flex flex-wrap gap-2">
                {s.needs_reconnect && <button className="btn btn-primary btn-sm" onClick={connect} disabled={busy}>Connect again</button>}
                <button className="btn btn-ghost btn-sm" onClick={disconnect} disabled={busy}>Disconnect</button>
              </div>
            </div>
          </>
        ) : <div><button className="btn btn-primary" onClick={connect} disabled={busy}>{busy ? 'Opening Etsy…' : 'Connect Etsy'}</button></div>}
      <p className="text-xs muted">The term “Etsy” is a trademark of Etsy, Inc. This application uses the Etsy API but is not endorsed or certified by Etsy, Inc.</p>
    </section>
  )
}
