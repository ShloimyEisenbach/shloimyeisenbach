import { anonKey, json, supaUrl, type Env } from '../_lib'
import { etsyDb, EtsyError, getEtsyAccess } from '../_etsy'
import { bearer, isOwner } from '../_etsy-role'
import { deliver, findPrinterOrders, orderMail, PrinterError, readLabels, readPrinterSettings, sampleMail, sendClaimed, shopName, type PrinterMail, type PrinterSettings } from '../_etsy-printer'

/**
 * POST /api/etsy/printer, for the owner only: emails to the printing company.
 * A form with "data" ({ action: 'list' | 'settings' | 'preview' | 'send' | 'skip' | 'test', … } as JSON) and, for "send",
 * the shipping label in "label". "send" repeats the digest from "preview", so an email that changed meanwhile isn't sent unseen.
 * "test" only ever goes to the signed-in owner's own address.
 */
const EMAIL = /^[^\s@<>,;"]{1,64}@[^\s@<>,;"]{1,190}\.[^\s@<>,;"]{2,}$/
const shown = (m: PrinterMail) => ({ to: m.to, from: m.from, reply_to: m.replyTo, subject: m.subject, items: m.items, note: m.note, digest: m.digest })

interface Body { action?: string; receipt_id?: number; seen?: string; times?: number; digest?: string; no_label?: boolean; enabled?: boolean; printer_email?: string; reply_to?: string; note?: string }

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const answer = (data: unknown, status = 200) => json(data, status, { 'cache-control': 'no-store' })
  if (!supaUrl(env) || !anonKey(env) || !env.SUPABASE_SERVICE_ROLE_KEY) return answer({ error: 'The server isn’t configured.' }, 503)
  const token = bearer(request)
  if (!token) return answer({ error: 'Sign in again.' }, 401)
  if (!(await isOwner(env, token))) return answer({ error: 'Only the owner can do this.' }, 403)
  const form = await request.formData().catch(() => null)
  let body: Body = {}
  try { body = JSON.parse(String(form?.get('data') ?? '')) ?? {} } catch { return answer({ error: 'Invalid request.' }, 400) }
  const { action } = body

  try {
    const settings = await readPrinterSettings(env)
    if (!settings) return answer({ error: 'Run migration 0023_etsy_printer.sql again: its settings row is missing.' }, 503)

    if (action === 'list') {
      await findPrinterOrders(env)
      // Read apart, so finished orders can never push one that still needs the owner off the list
      const read = (statuses: string, max: number) => etsyDb(env, `etsy_printer_emails?status=in.(${statuses})&select=receipt_id,status,ordered_at,problem,sent_to,sent_at,with_label,times_sent,maybe_sent&order=ordered_at.desc&limit=${max}`)
      const [open, done] = await Promise.all([read('waiting,failed,unclear,sending', 1000), read('sent,skipped', 200)])
      return answer({ settings, emails: [...open, ...done], can_send: !!env.EMAIL })
    }

    if (action === 'settings') {
      const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
      const next = { enabled: body.enabled === true, printer_email: text(body.printer_email, 254).toLowerCase(), reply_to: text(body.reply_to, 254), note: text(body.note, 1000) }
      if (next.printer_email && !EMAIL.test(next.printer_email)) return answer({ error: 'The printing company’s email address doesn’t look right.' }, 400)
      if (next.reply_to && !EMAIL.test(next.reply_to)) return answer({ error: 'The address for replies doesn’t look right.' }, 400)
      if (next.enabled && !next.printer_email) return answer({ error: 'Add the printing company’s email address first.' }, 400)
      const enabled_at = !next.enabled ? null : settings.enabled ? settings.enabled_at : new Date().toISOString()
      const [saved] = await etsyDb<PrinterSettings>(env, 'etsy_printer_settings?id=eq.true&select=enabled,enabled_at,printer_email,reply_to,note', { method: 'PATCH', body: { ...next, enabled_at } })
      return answer({ settings: saved })
    }

    if (action === 'test') {
      const r = await fetch(`${supaUrl(env)}/auth/v1/user`, { headers: { apikey: anonKey(env), authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }).catch(() => null)
      const me = r?.ok ? ((await r.json().catch(() => null)) as { email?: string } | null)?.email : ''
      if (!me) return answer({ error: 'Couldn’t read your own email address. Sign in again.' }, 409)
      await deliver(env, await sampleMail({ ...settings, printer_email: me }), await shopName(env))
      return answer({ sent_to: me })
    }

    const id = body.receipt_id
    if (!Number.isSafeInteger(id) || id! <= 0) return answer({ error: 'Unknown order.' }, 400)
    const [row] = await etsyDb<{ status: string; times_sent: number }>(env, `etsy_printer_emails?receipt_id=eq.${id}&select=status,times_sent`)
    if (!row) return answer({ error: 'This order isn’t on the list.' }, 404)

    if (action === 'skip') {
      const done = await etsyDb(env, `etsy_printer_emails?receipt_id=eq.${id}&status=in.(waiting,failed,unclear)&select=receipt_id`, { method: 'PATCH', body: { status: 'skipped', problem: 'You chose not to send it.' } })
      return done.length ? answer({ ok: true }) : answer({ error: 'This order changed meanwhile. Look at the list again.' }, 409)
    }

    if (action === 'preview' || action === 'send') {
      if (!settings.enabled) return answer({ error: 'Printer emails are switched off.' }, 409)
      const labels = action === 'send' ? await readLabels((form!.getAll('label') as unknown[]).filter((f): f is File => f instanceof File && f.size > 0), String(id)) : []
      if (action === 'send' && !labels.length && body.no_label !== true) return answer({ error: 'Add the shipping label first.' }, 400)
      const access = await getEtsyAccess(env)
      if (!access) return answer({ error: 'Connect your Etsy shop in Site settings first.' }, 409)
      const shop = await shopName(env), mail = await orderMail(env, access, id!, settings, shop)
      if (action === 'preview') return answer({ mail: shown(mail), status: row.status, times_sent: row.times_sent })
      if (body.digest !== mail.digest) return answer({ error: 'This email changed since you opened it. Check it again.', changed: true, mail: shown(mail) }, 409)
      const mine: unknown = await etsyDb(env, 'rpc/etsy_printer_claim', { method: 'POST', body: { p_receipt: id, p_seen: body.seen ?? '', p_times: body.times ?? -1 } })
      if (mine !== true) return answer({ error: 'This email was already sent, or is being sent right now. Look at the list again.' }, 409)
      const problem = await sendClaimed(env, id!, mail, shop, labels)
      return problem ? answer({ error: problem }, 502) : answer({ sent_to: mail.to })
    }
    return answer({ error: 'Unknown action.' }, 400)
  } catch (e) {
    if (e instanceof PrinterError) return answer({ error: e.message }, 409)
    if (e instanceof EtsyError) return answer(e.code === 'setup' ? { error: 'Run migration 0023_etsy_printer.sql in Supabase first.', setup: true } : { error: e.code === 'reconnect' ? 'Etsy ended the connection. Connect your shop again in Site settings.' : 'That didn’t work. Try again.' }, 503)
    throw e
  }
}
