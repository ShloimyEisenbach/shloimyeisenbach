import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id?: string) => void } } }

let siteKey: Promise<string | null> | null = null
/** The public Turnstile site key, set on the Worker in Cloudflare (null when the bot check isn't set up). */
export function turnstileKey() {
  siteKey ??= fetch('/api/config', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: { turnstileSiteKey?: string | null }) => j.turnstileSiteKey || (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || null)
    .catch(() => null)
  return siteKey
}

let script: Promise<void> | null = null
const loadScript = () => (script ??= new Promise<void>((res, rej) => {
  if (window.turnstile) return res()
  const sc = document.createElement('script')
  sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  sc.async = true; sc.onload = () => res(); sc.onerror = () => { script = null; rej(new Error('Bot check failed to load')) }
  document.head.appendChild(sc)
}))

export interface BotCheckHandle { reset: () => void }

/**
 * Cloudflare Turnstile — a free "are you human" check. Most people never see a puzzle:
 * it checks the browser quietly and only asks for a click when something looks off.
 * Calls onState(required, token). When it isn't set up, required is false and nothing shows.
 */
export const BotCheck = forwardRef<BotCheckHandle, { onState: (required: boolean, token: string) => void; action?: string }>(function BotCheck({ onState, action }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const id = useRef<string | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  // Only a check that is actually on screen can be reset; with no check set up, nothing is required
  useImperativeHandle(ref, () => ({ reset: () => { if (!id.current) return; window.turnstile?.reset(id.current); onState(true, '') } }))
  useEffect(() => {
    let alive = true
    turnstileKey().then(async (key) => {
      if (!alive) return
      if (!key) return onState(false, '')
      onState(true, '')
      try { await loadScript() } catch { if (alive) setFailed(true); return }
      if (!alive || !box.current || id.current) return
      id.current = window.turnstile!.render(box.current, {
        sitekey: key, action, theme: document.documentElement.dataset.theme !== 'light' ? 'dark' : 'light', size: 'flexible',
        callback: (t: string) => onState(true, t), 'expired-callback': () => onState(true, ''), 'error-callback': () => onState(true, ''),
      })
    })
    return () => { alive = false; if (id.current) { window.turnstile?.remove(id.current); id.current = undefined } }
  }, [])
  return (
    <>
      <div ref={box} className="min-h-0 empty:hidden" />
      {failed && <p role="alert" className="text-sm text-red-500">The “are you human” check couldn’t load. Turn off any blocker for this site and refresh.</p>}
    </>
  )
})
