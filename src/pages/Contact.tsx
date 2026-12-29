import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '@/components/Blocks'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { logEvent } from '@/lib/analytics'
import { CharacterCountInputGroup } from '@/components/cilo/b-input-group-26'
import { RadioGroupChoiceCard, type ChoiceCardOption } from '@/components/cilo/b-radio-group-3'
import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'

const TOPICS: ChoiceCardOption[] = [
  { value: 'general', title: 'Just saying hello', description: 'A question, a thought or a thank you.' },
  { value: 'collaboration', title: 'Collaboration', description: 'Something we could make together.' },
  { value: 'project', title: 'A project idea', description: 'A website, an app or a business to build.' },
  { value: 'tools', title: 'Feedback on the tools', description: 'Something broken, missing or loved.' },
]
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

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const payload = {
      name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(), topic: String(f.get('topic') || 'general'),
      message: message.trim(), website: String(f.get('website') || ''), elapsed: Date.now() - started.current, token,
    }
    if (payload.message.length < 10) return setState({ kind: 'error', message: 'Write a little more — at least 10 characters.' })
    if (messageLength(message) > MESSAGE_LIMIT) return setState({ kind: 'error', message: `Shorten your message to ${MESSAGE_LIMIT.toLocaleString('en-US')} characters.` })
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
      setState({ kind: 'error', message: (err as Error).message + (s.email_public ? ` You can also email ${s.email_public}.` : '') })
      check.current?.reset()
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
          <form onSubmit={submit} className="grid gap-5" noValidate={false} data-clarity-mask="true">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="field">Your name<input name="name" required maxLength={120} className="input" autoComplete="name" /></label>
              <label className="field">Email<input name="email" type="email" required maxLength={200} className="input" autoComplete="email" /></label>
            </div>
            <div className="field">
              <span id="contact-topic">What is it about?</span>
              <RadioGroupChoiceCard name="topic" options={TOPICS} aria-labelledby="contact-topic" className="sm:grid-cols-2" />
            </div>
            <CharacterCountInputGroup label="Message" name="message" required minLength={10} rows={7} limit={MESSAGE_LIMIT} count={messageLength} value={message} onValueChange={setMessage} actionLabel={null} className="max-w-none" />
            <label aria-hidden className="absolute left-[-9999px]">Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
            <BotCheck ref={check} action="contact" onState={(req, t) => { setNeedCheck(req); setToken(t) }} />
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
