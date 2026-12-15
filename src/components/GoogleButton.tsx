import { useEffect, useRef, useState } from 'react'
import { signInWithGoogle, signInWithGoogleIdToken } from '@/lib/account'
import { IconGoogle } from './Icons'

type GisId = { initialize: (o: Record<string, unknown>) => void; renderButton: (el: HTMLElement, o: Record<string, unknown>) => void }
const gid = () => (window as unknown as { google?: { accounts?: { id?: GisId } } }).google?.accounts?.id

let cfg: Promise<string | null> | null = null
const clientId = () => (cfg ??= fetch('/api/config').then((r) => (r.ok ? r.json() : {})).then((j: { googleClientId?: string | null }) => j.googleClientId ?? null).catch(() => null))
let gis: Promise<void> | null = null
const loadGis = () => (gis ??= new Promise<void>((res, rej) => {
  if (gid()) return res()
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true
  s.onload = () => res(); s.onerror = () => { gis = null; rej(new Error('Google sign-in couldn’t load')) }
  document.head.appendChild(s)
}))
const sha256hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

/**
 * Google's own "Sign in with Google" button, running on this site's domain, so Google shows
 * shloimyeisenbach.com (not the database address). Falls back to the redirect flow if it can't load.
 */
export function GoogleButton({ onError, size = 'large' }: { onError?: (m: string) => void; size?: 'large' | 'medium' }) {
  const box = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'loading' | 'gis' | 'fallback'>('loading')
  useEffect(() => {
    let alive = true
    ;(async () => {
      const id = await clientId()
      if (!id) return alive && setMode('fallback')
      try { await loadGis() } catch { return alive && setMode('fallback') }
      if (!alive || !box.current) return
      // Nonce ties Google's answer to this page so it can't be replayed
      const raw = crypto.randomUUID() + crypto.randomUUID()
      gid()!.initialize({
        client_id: id, nonce: await sha256hex(raw), use_fedcm_for_button: true, ux_mode: 'popup',
        callback: (r: { credential?: string }) => { if (r.credential) signInWithGoogleIdToken(r.credential, raw).catch((e) => onError?.((e as Error).message)) },
      })
      gid()!.renderButton(box.current, { type: 'standard', theme: document.documentElement.dataset.theme !== 'light' ? 'filled_black' : 'outline', size, text: 'continue_with', shape: 'pill', width: Math.round(Math.max(200, Math.min(400, box.current.getBoundingClientRect().width || box.current.parentElement?.getBoundingClientRect().width || 280))) })
      setMode('gis')
    })()
    return () => { alive = false }
  }, [])
  return (
    <>
      {/* Kept in the layout while loading so Google can measure the space it has */}
      <div ref={box} className={mode === 'gis' ? 'flex min-h-[44px] w-full max-w-[400px] justify-center overflow-hidden rounded-full' : mode === 'loading' ? 'pointer-events-none h-0 w-full max-w-[400px] overflow-hidden opacity-0' : 'hidden'} />
      {mode === 'fallback' && <button className="btn btn-ghost w-full" onClick={() => signInWithGoogle().catch((e) => onError?.(e.message))}><IconGoogle />Continue with Google</button>}
      {mode === 'loading' && <div className="h-11 w-full" aria-hidden />}
    </>
  )
}
