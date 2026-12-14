import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '@/components/Blocks'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { logEvent } from '@/lib/analytics'

const TURNSTILE = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

type State = { kind: 'idle' | 'sending' | 'sent' | 'error'; message?: string }

export default function Contact() {
  const { bundle } = useSite()
  const s = bundle.settings
  useMeta('Contact', 'Get in touch with Shloimy Eisenbach about projects and collaboration.')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [token, setToken] = useState('')
  const started = useRef(Date.now())
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string>()

  useEffect(() => {
    if (!TURNSTILE) return
    const render = () => { if (box.current && window.turnstile && !widget.current) widget.current = window.turnstile.render(box.current, { sitekey: TURNSTILE, callback: setToken, theme: 'auto' }) }
    if (window.turnstile) { render(); return }
    const sc = document.createElement('script')
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    sc.async = true; sc.onload = render
    document.head.appendChild(sc)
  }, [])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const payload = {
      name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(), topic: String(f.get('topic') || 'general'),
      message: String(f.get('message') || '').trim(), website: String(f.get('website') || ''), elapsed: Date.now() - started.current, token,
    }
    if (payload.message.length < 10) return setState({ kind: 'error', message: 'Write a little more — at least 10 characters.' })
    if (TURNSTILE && !token) return setState({ kind: 'error', message: 'Complete the verification check above the button.' })
    setState({ kind: 'sending' })
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'The message service is unavailable right now.')
      setState({ kind: 'sent' })
      logEvent('contact', payload.topic)
      e.currentTarget?.reset()
    } catch (err) {
      setState({ kind: 'error', message: (err as Error).message + (s.email_public ? ` You can also email ${s.email_public}.` : '') })
      if (widget.current) window.turnstile?.reset(widget.current)
    }
  }

  return (
    <>
      <PageHeader title="Let’s talk" lede={s.collaboration_note} />
      <section className="wrap grid gap-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        {state.kind === 'sent' ? (
          <div className="tile rounded-[28px] p-10" role="status">
            <h2 className="h2">Message sent.</h2>
            <p className="mt-4 text-lg muted">Thanks for writing. I read every message and reply when I can.</p>
            <button className="btn btn-ghost mt-8" onClick={() => setState({ kind: 'idle' })}>Send another</button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-5" noValidate={false}>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="field">Your name<input name="name" required maxLength={120} className="input" autoComplete="name" /></label>
              <label className="field">Email<input name="email" type="email" required maxLength={200} className="input" autoComplete="email" /></label>
            </div>
            <label className="field">What is it about?
              <select name="topic" className="input"><option value="general">Just saying hello</option><option value="collaboration">Collaboration</option><option value="project">A project idea</option><option value="tools">Feedback on the tools</option></select>
            </label>
            <label className="field">Message<textarea name="message" required minLength={10} maxLength={5000} rows={7} className="input" /></label>
            <label aria-hidden className="absolute left-[-9999px]">Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
            {TURNSTILE && <div ref={box} />}
            {state.kind === 'error' && <p role="alert" className="text-[15px] text-red-500">{state.message}</p>}
            <div><button className="btn btn-primary" disabled={state.kind === 'sending'}>{state.kind === 'sending' ? 'Sending…' : 'Send message'}</button></div>
          </form>
        )}
        <aside className="grid content-start gap-2">
          <h2 className="mb-2 text-sm muted">Elsewhere</h2>
          {s.socials.map((l) => <a key={l.url} href={l.url} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="flex justify-between border-b hairline py-3 text-lg"><span>{l.label}</span><span className="muted">↗</span></a>)}
        </aside>
      </section>
    </>
  )
}
