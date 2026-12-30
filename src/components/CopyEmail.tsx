import { useState } from 'react'
import { logEvent } from '@/lib/analytics'
import { cn } from '@/lib/utils'

/** The email address as a link, with a button that copies it. */
export function CopyEmail({ email, large }: { email: string; large?: boolean }) {
  const [state, set] = useState<'idle' | 'ok' | 'no'>('idle')
  const copy = async () => {
    try { await navigator.clipboard.writeText(email); set('ok'); logEvent('link', 'Copy email') } catch { set('no') }
    setTimeout(() => set('idle'), 2400)
  }
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href={`mailto:${email}`} className={cn('inline-flex min-h-11 items-center font-[570] tracking-[-0.015em] underline decoration-[var(--faint)] underline-offset-[6px] [overflow-wrap:anywhere] hover:decoration-current', large ? 'text-[clamp(1.1rem,1.7vw,1.35rem)]' : 'text-[17px]')}>{email}</a>
      <button type="button" onClick={copy} className="btn btn-ghost !h-11 !px-5">{state === 'ok' ? 'Copied' : 'Copy email'}</button>
      <span role="status" className={state === 'no' ? 'text-[14px] muted' : 'sr-only'}>{state === 'ok' ? 'Email address copied' : state === 'no' ? 'Your browser blocked copying. Press and hold the address instead.' : ''}</span>
    </span>
  )
}
