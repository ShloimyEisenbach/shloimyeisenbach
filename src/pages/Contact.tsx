import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '@/components/Blocks'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { logEvent } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { CopyEmail } from '@/components/CopyEmail'
import { contactEmail } from '@/lib/home'
import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'

/** The server keeps this many characters of a message (functions/api/contact.ts), counted the same way */
const MESSAGE_LIMIT = 5000
const messageLength = (s: string) => s.trim().length

type State = { kind: 'idle' | 'sending' | 'sent' | 'error'; message?: string }

export default function Contact() {
  const { bundle } = useSite()
  const s = bundle.settings
  useMeta('Contact', 'Get in touch with Shloimy Eisenbach about projects and collaboration.')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const started = useRef(Date.now())
  const [needCheck, setNeedCheck] = useState(false)
  const check = useRef<BotCheckHandle>(null)

  const email = contactEmail(s)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: '' } : e))

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const payload = {
      name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(), topic: 'general',
      message: message.trim(), website: String(f.get('website') || ''), elapsed: Date.now() - started.current, token,
    }
    const bad: Record<string, string> = {}
    if (!payload.name) bad.name = 'Enter your name.'
    if (!/^\S+@\S+\.\S+$/.test(payload.email)) bad.email = 'Enter an email address like name@example.com, so I can answer.'
    if (payload.message.length < 10) bad.message = 'Write a little more, at least 10 characters.'
    else if (messageLength(message) > MESSAGE_LIMIT) bad.message = `Shorten your message to ${MESSAGE_LIMIT.toLocaleString('en-US')} characters.`
    setErrors(bad)
    const first = Object.keys(bad)[0]
    if (first) { setState({ kind: 'idle' }); (form.current?.elements.namedItem(first) as HTMLElement | null)?.focus(); return }
    if (needCheck && !token) return setState({ kind: 'error', message: 'Complete the verification check above the button.' })
    setState({ kind: 'sending' })
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'The message service is unavailable right now.')
      setState({ kind: 'sent' })
      setMessage('')
      logEvent('contact', payload.topic)
    } catch (err) {
      setState({ kind: 'error', message: (err as Error).message + (email ? ` You can also email ${email}.` : '') })
      check.current?.reset()
    }
  }

  const field = (name: string) => ({ name, 'aria-invalid': !!errors[name] || undefined, 'aria-describedby': errors[name] ? `${name}-error` : undefined, onInput: () => clear(name), className: 'input !h-14 !text-[17px]' })
  const problem = (name: string) => errors[name] && <span id={`${name}-error`} className="text-[15px] text-[var(--bad)]">{errors[name]}</span>
  return (
    <>
      <PageHeader title="Let’s talk" lede={s.collaboration_note} />
      <section className={cn('wrap grid gap-14', email && 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20')}>
        {state.kind === 'sent' ? (
          <div className="self-start" role="status">
            <h2 className="h2">Message sent.</h2>
            <p className="mt-4 text-lg muted">Thanks for writing. I read every message and reply when I can.</p>
            <button className="btn btn-ghost mt-8" onClick={() => { started.current = Date.now(); setState({ kind: 'idle' }) }}>Send another</button>
          </div>
        ) : (
          <form ref={form} onSubmit={submit} className="grid gap-6" noValidate data-clarity-mask="true">
            <label className="field !text-[15px]">Name<input {...field('name')} required maxLength={120} autoComplete="name" />{problem('name')}</label>
            <label className="field !text-[15px]">Email<input {...field('email')} type="email" inputMode="email" required maxLength={200} autoComplete="email" />{problem('email')}</label>
            <label className="field !text-[15px]">Message<textarea {...field('message')} required rows={6} dir="auto" value={message} onChange={(e) => setMessage(e.target.value)} className="input min-h-44 !py-3.5 !text-[17px]" />{problem('message')}{messageLength(message) > MESSAGE_LIMIT - 500 && <span>{(MESSAGE_LIMIT - messageLength(message)).toLocaleString('en-US')} characters left</span>}</label>
            <label aria-hidden className="absolute left-[-9999px]">Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
            <BotCheck ref={check} action="contact" onState={(req, t) => { setNeedCheck(req); setToken(t) }} />
            {state.kind === 'error' && <p role="alert" className="text-[15px] text-[var(--bad)]">{state.message}</p>}
            <div><button className="btn btn-primary !h-14 !px-8 max-sm:w-full" disabled={state.kind === 'sending'}>{state.kind === 'sending' ? 'Sending…' : 'Send Message'}</button></div>
          </form>
        )}
        {email && (
          <aside className="self-start border-t hairline pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-1">
            <h2 className="mb-3 text-[clamp(1.4rem,2vw,1.7rem)] font-[600] tracking-[-0.03em]">Prefer email?</h2>
            <CopyEmail email={email} large />
          </aside>
        )}
      </section>
    </>
  )
}
