import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { useToast } from './ui'
import { ago, countryName, flag } from './Visitors'

interface Block { ip_hash: string; ip_mask: string | null; country: string | null; reason: string; path: string | null; strikes: number; hits: number; permanent?: boolean; network?: string | null; created_at: string; last_at: string; blocked_until: string }

/** Addresses the site blocked automatically for hacking attempts, with an Unblock button. */
export function Blocked() {
  const toast = useToast()
  const [rows, setRows] = useState<Block[] | null>(null)
  const [err, setErr] = useState('')
  const [all, setAll] = useState(false)
  const load = () => sb().from('blocked_ips').select('*').order('last_at', { ascending: false }).limit(200).then(({ data, error }) => {
    if (error) setErr(error.code === '42P01' || error.code === 'PGRST205' || /blocked_ips/.test(error.message) ? 'setup' : error.message)
    else { setErr(''); setRows(data as Block[]) }
  })
  useEffect(() => { load() }, [])
  const unblock = async (b: Block) => {
    const { error } = await sb().from('blocked_ips').update({ blocked_until: new Date().toISOString() }).eq('ip_hash', b.ip_hash)
    if (error) toast(error.message, 'error'); else { toast('Unblocked. It takes up to a minute to clear everywhere.'); load() }
  }
  const forever = (b: Block) => !!b.permanent || new Date(b.blocked_until).getTime() - Date.now() > 50 * 365 * 864e5
  const active = (b: Block) => new Date(b.blocked_until).getTime() > Date.now()
  const list = (rows ?? []).filter((b) => all || active(b))
  const nActive = (rows ?? []).filter(active).length
  return (
    <section className="tile grid gap-4 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-[620]">Automatic blocking</h2>
        <span className="rounded-full bg-green-500/15 px-2.5 py-1 text-xs font-medium text-green-600">On</span>
      </div>
      <p className="text-sm muted">The site blocks an internet connection on its own when it sees a hacking attempt: scanning for WordPress, <code>.env</code> or <code>.git</code> files, attack code in a link, repeatedly trying admin functions without permission, or flooding the site with requests. Bots on rented cloud servers are blocked forever, and each time they come back they get stuck in a slow trap for about a minute and a half. Home and mobile connections are blocked for 24 hours, then 7 days if they come back. Browsers where you’re signed in here are never blocked.</p>
      {err === 'setup' ? (
        <p className="rounded-xl bg-amber-500/15 p-3 text-sm">One-time setup: run <b>supabase/migrations/0012_auto_block.sql</b> in the Supabase SQL Editor. Blocking starts after that.</p>
      ) : err ? <p role="alert" className="text-sm text-red-500">{err}</p> : rows === null ? <p className="text-sm muted">Loading…</p> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span><b className="font-[620]">{nActive}</b> blocked right now</span>
            {rows.length > nActive && <button className="btn btn-ghost btn-sm" onClick={() => setAll((x) => !x)}>{all ? 'Show only active' : `Show past blocks (${rows.length - nActive})`}</button>}
          </div>
          {list.length === 0 ? <p className="rounded-xl bg-[var(--surface-2)] p-4 text-center text-sm muted">{nActive === 0 ? 'Nothing blocked. All quiet.' : ''}</p> : (
            <ul className="grid gap-2">
              {list.map((b) => (
                <li key={b.ip_hash} className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--surface-2)] px-4 py-3">
                  <span className="text-2xl leading-none">{flag(b.country)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{b.reason}{active(b) && forever(b) && <span className="ml-2 inline-block rounded-full bg-red-500/15 px-2 py-0.5 align-middle text-[11px] font-[620] text-red-600 dark:text-red-400">Blocked forever</span>}</span>
                    <span className="block break-all text-xs muted">{[b.ip_mask, b.country && countryName(b.country), b.network, b.path].filter(Boolean).join(' · ')}</span>
                    <span className="block text-xs muted">{ago(b.last_at)}{b.strikes > 1 ? ` · ${b.strikes} times` : ''}{!active(b) ? ' · no longer blocked' : forever(b) ? '' : ` · blocked until ${new Date(b.blocked_until).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}</span>
                  </span>
                  {active(b) && <button className="btn btn-ghost btn-sm shrink-0" onClick={() => unblock(b)}>Unblock</button>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">Extra free protection in Cloudflare (recommended)</summary>
        <ol className="mt-2 grid list-decimal gap-1 pl-5 muted">
          <li>Open the Cloudflare dashboard and choose <b>shloimyeisenbach.com</b>.</li>
          <li><b>Security → Bots</b>: turn on <b>Bot Fight Mode</b>.</li>
          <li><b>Security → WAF → Managed rules</b>: turn on the <b>Cloudflare Free Managed Ruleset</b> if it’s offered.</li>
          <li><b>Security → Settings</b>: set <b>Security level</b> to <b>Medium</b> and turn on <b>Browser integrity check</b>.</li>
        </ol>
        <p className="mt-2 muted">These stop known attackers before they reach the site. Sign-ins and saved data are protected separately by Supabase’s own rules and limits, and by your login code.</p>
      </details>
    </section>
  )
}
