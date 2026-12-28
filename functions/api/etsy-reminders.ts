import { anonKey, json, supaUrl, type Env } from '../_lib'
import { etsyDb, EtsyError } from '../_etsy'
import { bearer, caller, etsyRole } from '../_etsy-role'
import { sendReminder, type ReminderMail } from '../_etsy-reminders'

/**
 * POST /api/etsy/reminders: sends the signed-in person a test of their own reminder email, to their own address only.
 * There is nothing to choose in the request. The settings themselves are saved straight to the database, which checks them.
 */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const answer = (data: unknown, status = 200) => json(data, status, { 'cache-control': 'no-store' })
  if (!supaUrl(env) || !anonKey(env) || !env.SUPABASE_SERVICE_ROLE_KEY) return answer({ error: 'The server isn’t configured.' }, 503)
  const token = bearer(request)
  if (!token) return answer({ error: 'Sign in again.' }, 401)
  if (!(await etsyRole(env, token))) return answer({ error: 'Not allowed.' }, 403)
  const { id } = caller(token) // the database just accepted this token
  if (!id) return answer({ error: 'Sign in again.' }, 401)
  try {
    const mail = (await etsyDb(env, 'rpc/etsy_reminder_test', { method: 'POST', body: { p_user: id } })) as unknown as ReminderMail | null
    if (!mail?.email) return answer({ error: 'Wait a minute before sending another test.' }, 429)
    const problem = await sendReminder(env, mail, true)
    await etsyDb(env, 'rpc/etsy_reminders_done', { method: 'POST', prefer: 'return=minimal', body: { p_results: [{ user_id: id, problem }] } }).catch(() => {})
    return problem ? answer({ error: problem }, 502) : answer({ sent_to: mail.email })
  } catch (e) {
    if (e instanceof EtsyError) return answer({ error: e.code === 'setup' ? 'Reminder emails need the database file 0025_etsy_private_todos.sql first.' : 'That didn’t work. Try again.' }, 503)
    throw e
  }
}
