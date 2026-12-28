import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { db } from '../api'
import { Card, ago } from '../Visitors'
import { Field, Modal, Toggle, useToast } from '../ui'
import { plural, type EtsyOrder } from './data'

interface Settings { enabled: boolean; enabled_at: string | null; printer_email: string; reply_to: string; note: string }
type Status = 'waiting' | 'sending' | 'sent' | 'failed' | 'unclear' | 'skipped'
interface Email { receipt_id: number; status: Status; ordered_at: string; problem: string | null; sent_to: string | null; sent_at: string | null; with_label: boolean | null; times_sent: number }
interface Answer { name: string; value: string }
interface Mail { to: string; from: string; reply_to: string; subject: string; note: string; digest: string; items: { title: string; quantity: number; sku: string; options: Answer[]; personalization: Answer[]; image: string | null }[] }
interface Reply { error?: string; setup?: boolean; settings?: Settings; emails?: Email[]; can_send?: boolean; mail?: Mail; changed?: boolean; sent_to?: string }

const NAME: Record<Status, string> = { waiting: 'To send', sending: 'Sending…', sent: 'Sent', failed: 'Not sent', unclear: 'Not sure it was sent', skipped: 'Skipped' }
const NO_ANSWER = 'Couldn’t reach the server.'
const day = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

async function ask(data: object, labels: File[] = []): Promise<Reply> {
  const { data: s } = await db().auth.getSession()
  const form = new FormData()
  form.set('data', JSON.stringify(data))
  labels.forEach((f) => form.append('label', f))
  const r = await fetch('/api/etsy/printer', { method: 'POST', headers: { authorization: `Bearer ${s.session?.access_token ?? ''}` }, body: form }).catch(() => null)
  const j = r && ((await r.json().catch(() => null)) as Reply | null)
  return j && (r!.ok || j.error) ? j : { error: NO_ANSWER }
}

const Problem = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm">{children}</p>

/** Shows exactly what the printing company will get, then sends it with the shipping label. */
function Review({ email, onDone }: { email: Email; onDone: (message?: string) => void }) {
  const [mail, setMail] = useState<Mail | null>(null)
  const [err, setErr] = useState('')
  const [labels, setLabels] = useState<File[]>([])
  const [without, setWithout] = useState(false)
  const [again, setAgain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const maybeSent = email.times_sent > 0 || email.status === 'unclear'
  useEffect(() => { ask({ action: 'preview', receipt_id: email.receipt_id }).then((r) => { if (r.mail) setMail(r.mail); else setErr(r.error ?? NO_ANSWER) }) }, [email.receipt_id])

  const send = async () => {
    setBusy(true); setErr('')
    const r = await ask({ action: 'send', receipt_id: email.receipt_id, seen: email.status, times: email.times_sent, digest: mail!.digest, no_label: without }, labels)
    setBusy(false)
    if (r.sent_to) return onDone(`Sent to ${r.sent_to}`)
    if (r.changed && r.mail) setMail(r.mail)
    // After any other problem the order may have a new status, so this window can't send it again
    else setOver(true)
    setErr(r.error === NO_ANSWER ? 'Couldn’t tell whether the email went out. Look at the list before trying again.' : r.error ?? NO_ANSWER)
  }
  return (
    <div className="grid gap-4">
      {err && <Problem>{err}</Problem>}
      {!mail ? !err && <p className="muted">Reading the order from Etsy…</p> : <>
        <dl className="grid gap-1 text-sm">
          <div><dt className="inline muted">To: </dt><dd className="inline break-all">{mail.to}</dd></div>
          <div><dt className="inline muted">Subject: </dt><dd className="inline">{mail.subject}</dd></div>
          {mail.reply_to && <div><dt className="inline muted">Replies go to: </dt><dd className="inline break-all">{mail.reply_to}</dd></div>}
        </dl>
        {mail.items.map((i, k) => (
          <div key={k} className="grid gap-3 rounded-2xl p-4 ring-1 ring-[var(--line)]">
            <div className="flex gap-3">
              {i.image && <img src={i.image} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 text-sm"><b className="font-[620]">{i.title}</b><div className="mt-1 muted">Quantity: {i.quantity}{i.sku && ` · SKU: ${i.sku}`}</div>{i.options.map((o, n) => <div key={n} className="muted">{o.name}: {o.value}</div>)}</div>
            </div>
            {i.personalization.map((a, n) => <div key={n} className="rounded-xl bg-[var(--surface-2)] px-4 py-3"><div className="text-xs muted">{a.name}</div><div dir="auto" className="mt-1 whitespace-pre-wrap break-words font-[620]">{a.value}</div></div>)}
          </div>
        ))}
        {mail.note && <p className="whitespace-pre-wrap text-sm">{mail.note}</p>}
        <Field label="Shipping label" hint={labels.length ? `${labels.map((f) => f.name).join(', ')}. Check that it belongs to order ${email.receipt_id}.` : 'PDF, PNG or JPG. It is attached to the email and not kept here.'}>
          <input type="file" multiple accept="application/pdf,image/png,image/jpeg" className="input !h-auto py-2" disabled={busy || over} onChange={(e) => { setLabels([...(e.target.files ?? [])]); setWithout(false) }} />
        </Field>
        {!labels.length && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={without} onChange={(e) => setWithout(e.target.checked)} />Send without a shipping label</label>}
        {maybeSent && <label className="flex items-start gap-3 rounded-xl bg-amber-500/15 px-4 py-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={again} onChange={(e) => setAgain(e.target.checked)} /><span>{email.times_sent ? 'This order was already sent.' : 'This order may already have been sent.'} Send it again, even though it could be printed twice.</span></label>}
      </>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn btn-ghost" disabled={busy} onClick={() => onDone()}>{over || !mail ? 'Back to the list' : 'Cancel'}</button>
        {mail && !over && <button className="btn btn-primary" disabled={busy || (!labels.length && !without) || (maybeSent && !again)} onClick={send}>{busy ? 'Sending…' : 'Send to printer'}</button>}
      </div>
    </div>
  )
}

function Setup({ settings, canSend, onSaved }: { settings: Settings; canSend: boolean; onSaved: () => void }) {
  const toast = useToast()
  const [s, setS] = useState(settings)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }))
  const dirty = (['enabled', 'printer_email', 'reply_to', 'note'] as const).some((k) => s[k] !== settings[k])
  const run = async (data: object, done: (r: Reply) => void) => {
    setBusy(true); setErr('')
    const r = await ask(data)
    setBusy(false)
    if (r.error) setErr(r.error); else done(r)
  }
  return (
    <Card title="Settings">
      <form className="grid gap-4" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); run({ action: 'settings', ...s }, (r) => { setS(r.settings!); toast('Saved'); onSaved() }) }}>
        {!canSend && <p className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm">Email sending isn’t set up on the server yet, so nothing can be sent.</p>}
        <Toggle label="List new personalized orders here" checked={s.enabled} onChange={(v) => set('enabled', v)} />
        <p className="-mt-2 text-sm muted">Only orders placed after you switch this on. Nothing is sent until you press Send on an order.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Printing company’s email" hint="They must first press the link in Cloudflare’s confirmation email."><input className="input" type="email" autoComplete="off" value={s.printer_email} onChange={(e) => set('printer_email', e.target.value)} /></Field>
          <Field label="Their replies go to" hint="Your own email address."><input className="input" type="email" value={s.reply_to} onChange={(e) => set('reply_to', e.target.value)} /></Field>
        </div>
        <Field label="Note on every email (optional)"><textarea className="input" rows={2} maxLength={1000} value={s.note} onChange={(e) => set('note', e.target.value)} /></Field>
        {err && <Problem>{err}</Problem>}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={busy || !dirty}>Save</button>
          <button type="button" className="btn btn-ghost" disabled={busy || dirty || !canSend} onClick={() => run({ action: 'test' }, (r) => toast(`Test sent to ${r.sent_to}`))}>Send me a test</button>
        </div>
      </form>
    </Card>
  )
}

/** Personalized orders for the printing company: check, add the label, send. For the owner only; the server checks that too. */
export function Printer({ orders }: { orders: EtsyOrder[] }) {
  const toast = useToast()
  const [data, setData] = useState<Reply | null>(null)
  const [open, setOpen] = useState<Email | null>(null)
  const [all, setAll] = useState(false)
  const latest = useRef(0)
  const load = useCallback(async () => {
    const n = ++latest.current, r = await ask({ action: 'list' })
    if (n === latest.current) setData((old) => (r.error && old?.settings ? { ...old, error: r.error } : r))
  }, [])
  useEffect(() => { load() }, [load, orders])
  const items = useMemo(() => new Map(orders.map((o) => [o.receipt_id, o.items.map((i) => i.title).join(', ')])), [orders])
  const skip = async (e: Email) => {
    if (!window.confirm(`Take order ${e.receipt_id} off the list without sending it? You can still send it later.`)) return
    const r = await ask({ action: 'skip', receipt_id: e.receipt_id })
    if (r.error) toast(r.error, 'error')
    load()
  }

  if (!data) return <p className="muted">Loading…</p>
  if (!data.settings) return <div role="status" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{data.setup ? <>Run <b className="font-[620]">supabase/migrations/0023_etsy_printer.sql</b> in the Supabase SQL Editor, then refresh this page.</> : <>{data.error} <button className="underline" onClick={load}>Try again</button></>}</div>
  const emails = data.emails ?? [], on = data.settings.enabled
  const todo = emails.filter((e) => ['waiting', 'failed', 'unclear', 'sending'].includes(e.status)).reverse(), done = emails.filter((e) => e.status === 'sent' || e.status === 'skipped')
  const row = (e: Email) => (
    <li key={e.receipt_id} className="tile flex flex-wrap items-start gap-3 rounded-2xl px-4 py-3">
      <div className="min-w-0 flex-1 basis-52">
        <div className="font-medium">{items.get(e.receipt_id) || `Order ${e.receipt_id}`}</div>
        <div className="mt-0.5 text-sm muted">#{e.receipt_id} · ordered {day(e.ordered_at)}{e.sent_at && ` · sent ${ago(e.sent_at)} to ${e.sent_to}${e.with_label ? '' : ', without a label'}${e.times_sent > 1 ? ` · ${e.times_sent} times` : ''}`}</div>
        {e.problem && <div className="mt-1 text-sm">{e.problem}</div>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium ${e.status === 'failed' || e.status === 'unclear' ? 'bg-red-500/15' : e.status === 'waiting' ? 'bg-amber-500/20' : 'bg-[var(--surface-2)]'}`}>{NAME[e.status]}</span>
        {on && e.status !== 'sending' && <button className={`btn btn-sm ${e.status === 'sent' || e.status === 'skipped' ? 'btn-ghost' : 'btn-primary'}`} aria-label={`${e.status === 'sent' ? 'Resend' : 'Check and send'} order ${e.receipt_id}`} onClick={() => setOpen(e)}>{e.status === 'sent' ? 'Resend' : 'Check and send'}</button>}
        {['waiting', 'failed', 'unclear'].includes(e.status) && <button className="btn btn-ghost btn-sm" aria-label={`Skip order ${e.receipt_id}`} onClick={() => skip(e)}>Skip</button>}
      </div>
    </li>
  )
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {data.error && <Problem>{data.error} This list may be out of date.</Problem>}
      <section className="grid gap-3">
        <h2 className="text-lg font-[620]">To send{on && ` · ${todo.length}`}</h2>
        {todo.length ? <ul className="grid gap-2">{todo.map(row)}</ul> : <p className="tile rounded-2xl p-8 text-center muted">{on ? 'No personalized orders are waiting. New ones appear after each sync.' : 'Printer emails are switched off. Fill in the settings below to start.'}</p>}
      </section>
      {done.length > 0 && <section className="grid gap-3"><h2 className="text-lg font-[620]">Done</h2><ul className="grid gap-2">{(all ? done : done.slice(0, 10)).map(row)}</ul>{!all && done.length > 10 && <button className="btn btn-ghost justify-self-center" onClick={() => setAll(true)}>Show all {plural(done.length, 'order')}</button>}</section>}
      <Setup key={JSON.stringify(data.settings)} settings={data.settings} canSend={!!data.can_send} onSaved={load} />
      <Modal open={!!open} onClose={() => { setOpen(null); load() }} title={`Order ${open?.receipt_id ?? ''}`}>{open && <Review key={open.receipt_id} email={open} onDone={(message) => { setOpen(null); if (message) toast(message); load() }} />}</Modal>
    </div>
  )
}
