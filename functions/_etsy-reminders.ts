import { etsyDb } from './_etsy'
import { sendProblem } from './_etsy-printer'
import { esc, type Env } from './_lib'
import { ETSY_HOST } from '../src/lib/etsyHost'

/**
 * Reminder emails: each person's own to-dos, at the time they chose (tables and rules in migration 0025).
 * The database decides who gets one and what is in it, and marks it before it is sent: one can be missed, never doubled.
 * Runs on its own timer, apart from the sync, because the free Cloudflare plan allows 50 requests per run.
 */
/** Must be one of the `crons` in wrangler.toml. */
export const REMINDER_CRON = '5 * * * *'
export const REMINDER_FROM = 'reminders@shloimyeisenbach.com'
const MAX = 20 // per run; the rest go an hour later
const LINK = `https://${ETSY_HOST}/?view=todos`

export interface ReminderMail {
  user_id: string; email: string
  /** The person's own date, 2026-12-28. */
  today: string
  include: 'due' | 'soon' | 'all'
  /** All of them; `todos` holds the first 50. */
  total: number
  todos: { title: string; due_on: string | null; receipt_id: number | null; listing_id: number | null }[]
}

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const count = (n: number) => `${n} Etsy to-do${n === 1 ? '' : 's'}`

export function composeReminder(m: ReminderMail, test = false) {
  const groups: [string, ReminderMail['todos']][] = [
    ['Late', m.todos.filter((t) => t.due_on && t.due_on < m.today)],
    ['Due today', m.todos.filter((t) => t.due_on === m.today)],
    ['Coming up', m.todos.filter((t) => t.due_on && t.due_on > m.today)],
    ['No due date', m.todos.filter((t) => !t.due_on)],
  ]
  const line = (t: ReminderMail['todos'][number]) => [t.title.replace(/\s+/g, ' '), t.receipt_id ? `order #${t.receipt_id}` : t.listing_id ? `listing #${t.listing_id}` : '', t.due_on && t.due_on !== m.today ? `due ${day(t.due_on)}` : ''].filter(Boolean)
  const used = groups.filter(([, list]) => list.length), more = m.total - m.todos.length
  const intro = m.total ? `You have ${count(m.total)}${m.include === 'all' ? ' open' : m.include === 'soon' ? ' due by ' + day(new Date(Date.parse(`${m.today}T12:00:00Z`) + 3 * 86400_000).toISOString().slice(0, 10)) : ' due'}.` : 'You have no to-dos for this reminder right now.'
  const why = 'You get this because you switched on reminder emails. Change or stop them on the dashboard, under To-dos, then My settings.'
  const text = [...(test ? ['This is a test.'] : []), intro, ...used.map(([name, list]) => [name.toUpperCase(), ...list.map((t) => `- ${line(t).join(', ')}`)].join('\n')), ...(more > 0 ? [`And ${more} more on the dashboard.`] : []), `Open your to-dos: ${LINK}`, why].join('\n\n')
  const html = `<div style="font:16px/1.5 Arial,sans-serif;color:#111;max-width:600px">${test ? '<p>This is a test.</p>' : ''}<p>${esc(intro)}</p>${used.map(([name, list]) => `
<p style="margin:20px 0 4px"><b>${name}</b></p><ul style="margin:0;padding-left:20px">${list.map((t) => { const [title, ...rest] = line(t); return `<li style="margin:4px 0" dir="auto">${esc(title)}${rest.length ? ` <span style="color:#555">(${esc(rest.join(', '))})</span>` : ''}</li>` }).join('')}</ul>`).join('')}${more > 0 ? `<p>And ${more} more on the dashboard.</p>` : ''}
<p style="margin:24px 0"><a href="${LINK}">Open your to-dos</a></p><p style="font-size:13px;color:#555">${esc(why)}</p></div>`
  return { subject: `${test ? 'Test: ' : ''}${m.total ? count(m.total) : 'Etsy to-dos'}`, text, html }
}

/** Sends one email. Returns what went wrong, or null. */
export async function sendReminder(env: Env, m: ReminderMail, test = false): Promise<string | null> {
  if (!env.EMAIL) return 'Email sending isn’t set up on the server yet.'
  try { await env.EMAIL.send({ to: m.email, from: { email: REMINDER_FROM, name: 'Etsy dashboard' }, ...composeReminder(m, test) }); return null } catch (e) {
    const p = sendProblem(e)
    return p.kind === 'unclear' ? 'It isn’t certain whether the last email went out.' : p.message
  }
}

export async function sendReminders(env: Env): Promise<void> {
  if (!env.EMAIL || !env.SUPABASE_SERVICE_ROLE_KEY) return
  try {
    const mails = await etsyDb<ReminderMail>(env, 'rpc/etsy_reminders_due', { method: 'POST', body: { p_max: MAX } })
    if (!mails.length) return
    const results = []
    for (const m of mails) results.push({ user_id: m.user_id, problem: await sendReminder(env, m) })
    await etsyDb(env, 'rpc/etsy_reminders_done', { method: 'POST', prefer: 'return=minimal', body: { p_results: results } })
  } catch (e) { console.error('Reminder emails:', e instanceof Error ? e.message : 'unknown') } // never names people or to-dos
}
