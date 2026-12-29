import { useState } from 'react'
import { db } from '../api'
import { all } from '../etsy/load'
import { useToast } from '../ui'
import { ago } from '../Visitors'

export interface KeyInfo { created_at: string; used_at: string | null }
export const loadKey = async () => (await all<KeyInfo>((a, b) => db().from('target_key').select('created_at,used_at').range(a, b)))[0] ?? null

const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

function Copy({ label, value }: { label: string; value: string }) {
  const toast = useToast()
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex gap-2"><input className="input min-w-0 flex-1 font-mono !text-sm" readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(value).then(() => toast('Copied'), () => toast('Couldn’t copy. Select the text and copy it yourself.', 'error'))}>Copy</button></div>
    </div>
  )
}

/** Makes the key the extension signs its numbers with. The browser makes it and only its fingerprint is saved, so it can be shown once. */
export function Connect({ info, onChange }: { info: KeyInfo | null; onChange: () => void }) {
  const [key, setKey] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<{ error: unknown }>, done: () => void) => {
    setBusy(true); setErr('')
    const failed = await work().then((r) => !!r.error, () => true)
    if (failed) setErr('That didn’t work. Try again.'); else { done(); onChange() }
    setBusy(false)
  }
  const make = () => {
    if (info && !window.confirm('Make a new key? The old one stops working right away.')) return
    const k = newKey()
    run(async () => db().from('target_key').upsert({ id: true, key_hash: await hash(k), created_at: new Date().toISOString(), used_at: null }), () => setKey(k))
  }
  const stop = () => window.confirm('Disconnect the extension? The numbers you have stay here.') && run(async () => db().from('target_key').delete().eq('id', true), () => setKey(''))
  return (
    <div className="grid gap-5">
      <p className="text-sm muted">The extension reads yesterday’s ad spend and sales from your Target ads page, in your own Chrome, and adds them here once a day. It can’t read anything on this site.</p>
      <p className="text-sm">{!info ? 'Not connected yet.' : info.used_at ? `Connected. Last numbers received ${ago(info.used_at)}.` : 'A key has been made, but nothing has come in yet.'}</p>
      {key && <div className="grid gap-4 rounded-2xl bg-[var(--surface-2)] p-4"><Copy label="Site address" value={location.origin} /><Copy label="Key" value={key} /><p className="text-sm">Paste both into the extension’s options now. The key won’t be shown again.</p></div>}
      {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={key ? 'btn btn-ghost' : 'btn btn-primary'} disabled={busy} onClick={make}>{info ? 'Make a new key' : 'Make a key'}</button>
        {info && <button className="btn btn-ghost" disabled={busy} onClick={stop}>Disconnect</button>}
      </div>
    </div>
  )
}
