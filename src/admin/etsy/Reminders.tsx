import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Field, Toggle, useToast } from '../ui'
import { DEFAULT_REMINDERS, INCLUDE, WEEKDAYS, hourLabel, loadReminders, saveReminders, testReminder, type ReminderDraft, type Reminders as Row } from './todoData'

const NOT_CONFIRMED = /isn’t confirmed in Cloudflare/

/** Someone's own settings. Nobody else sees them, the owner included. */
export function MySettings({ owner, onBack }: { owner: boolean; onBack: () => void }) {
  const toast = useToast()
  const [saved, setSaved] = useState<{ row: Row | null; email: string } | null>(null)
  const [d, setD] = useState<ReminderDraft>(DEFAULT_REMINDERS)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const load = useCallback(async (keepForm = false) => {
    try {
      const s = await loadReminders()
      setSaved(s); setFailed(false)
      if (!keepForm && s.row) { const { enabled, include, hour, days } = s.row; setD({ enabled, include, hour, days }) }
    } catch { setFailed(true) }
  }, [])
  useEffect(() => { load() }, [load])
  const set = (p: Partial<ReminderDraft>) => { setD({ ...d, ...p }); setErr('') }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!d.days.length) return setErr('Choose at least one day.')
    setBusy('save'); setErr('')
    try { await saveReminders(d); toast(d.enabled ? 'Reminder emails are on' : 'Saved. Reminder emails are off'); await load() } catch (x) { setErr((x as Error).message) }
    setBusy('')
  }
  const test = async () => {
    setBusy('test'); setErr('')
    const r = await testReminder()
    if (r.error) setErr(r.error); else toast(`Test sent to ${r.sent_to}`)
    await load(true); setBusy('')
  }
  const row = saved?.row, problem = err || row?.problem || ''
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div><button className="btn btn-ghost btn-sm" onClick={onBack}>Back to to-dos</button></div>
      <h2 className="text-xl font-[620]">My settings</h2>
      {failed ? <p role="alert">Couldn’t load your settings. <button className="underline" onClick={() => load()}>Try again</button></p> : !saved ? <p className="muted">Loading…</p> : (
        <form className="tile grid max-w-xl grid-cols-[minmax(0,1fr)] gap-5 rounded-2xl p-5" noValidate onSubmit={save}>
          <div>
            <h3 className="font-[620]">Reminder emails</h3>
            <p className="mt-1 text-sm muted">An email with your own to-dos{owner && ', and the ones nobody has yet'}, sent to <span className="break-all">{saved.email}</span>. On days with nothing to remind you of, no email comes. Only you can see and change these settings.</p>
          </div>
          <Toggle label="Send me reminder emails" checked={d.enabled} onChange={(enabled) => set({ enabled })} />
          <Field label="Which to-dos"><select className="input" value={d.include} onChange={(e) => set({ include: e.target.value as ReminderDraft['include'] })}>{INCLUDE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Time" hint="It can arrive up to an hour later."><select className="input" value={d.hour} onChange={(e) => set({ hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></Field>
          <div role="group" aria-label="Days" className="flex flex-wrap gap-2">
            {WEEKDAYS.map((name, i) => <button key={name} type="button" className="chip" aria-pressed={d.days.includes(i + 1)} onClick={() => set({ days: d.days.includes(i + 1) ? d.days.filter((x) => x !== i + 1) : [...d.days, i + 1] })}>{name}</button>)}
          </div>
          {problem && (
            <div role={err ? 'alert' : undefined} className="grid gap-1 rounded-xl bg-amber-500/15 px-4 py-3 text-sm">
              <p>{!err && 'The last email wasn’t sent. '}{problem}</p>
              {NOT_CONFIRMED.test(problem) && <p>{owner ? 'In Cloudflare, open Email Routing, then Destination Addresses, and add this address.' : 'Ask the owner to add your address in Cloudflare. You then get an email from Cloudflare with a link to press once.'}</p>}
            </div>
          )}
          {!problem && row?.sent_at && <p className="text-sm muted">Last email sent {new Date(row.sent_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={test}>{busy === 'test' ? 'Sending…' : 'Send me a test'}</button>
            <button className="btn btn-primary" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      )}
    </div>
  )
}
