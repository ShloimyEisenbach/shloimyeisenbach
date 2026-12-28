import { authHeaders, json, supaUrl, type Env } from '../_lib'
import { etsyDb, EtsyError } from '../_etsy'
import { bearer, isOwner } from '../_etsy-role'
import { ETSY_HOST } from '../../src/lib/etsyHost'

/**
 * POST /api/admin/etsy-managers: { action: 'list' | 'invite' | 'set_edit' | 'remove' }. The site owner only.
 * Managers can open the Etsy dashboard and nothing else (migration 0019_etsy_managers.sql).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const url = supaUrl(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !secret) return json({ error: 'The server isn’t configured.' }, 503)
  const token = bearer(request)
  if (!token) return json({ error: 'Sign in again.' }, 401)
  if (!(await isOwner(env, token))) return json({ error: 'Not allowed.' }, 403)

  const body = ((await request.json().catch(() => null)) ?? {}) as { action?: string; id?: string; email?: string; can_edit?: boolean }
  const answer = (data: unknown, status = 200) => json(data, status, { 'cache-control': 'no-store' })
  const auth = (path: string, method: string, data: unknown) => fetch(`${url}/auth/v1/${path}`, { method, headers: authHeaders(secret), body: JSON.stringify(data) })
  try {
    if (body.action === 'list') {
      const [managers, codes] = await Promise.all([
        etsyDb<{ user_id: string }>(env, 'etsy_managers?select=user_id,email,can_edit,added_at&order=added_at'),
        etsyDb<string>(env, 'rpc/etsy_manager_codes', { method: 'POST', body: {} }).catch(() => null), // null: migration 0020 hasn't been run
      ])
      return answer({ address: `https://${ETSY_HOST}`, managers: managers.map((m) => ({ ...m, login_code: codes && codes.includes(m.user_id) })) })
    }

    if (body.action === 'invite') {
      const email = String(body.email || '').trim().toLowerCase()
      if (!EMAIL.test(email)) return answer({ error: 'Enter a valid email address.' }, 400)
      // This function returns one object (or null), not rows
      const found = (await etsyDb(env, 'rpc/etsy_invite_lookup', { method: 'POST', body: { p_email: email } })) as unknown as { id: string; confirmed: boolean; admin: boolean } | null
      if (found?.admin) return answer({ error: 'That account already has full access.' }, 400)
      // Someone else may have signed up with this address without ever proving it's theirs, and would know its password.
      // Replace it before the invite confirms the address. (Must come first: a new password cancels older email links.)
      if (found && !found.confirmed) {
        const r = await auth(`admin/users/${found.id}`, 'PUT', { password: crypto.randomUUID() + crypto.randomUUID().slice(0, 30), user_metadata: { has_password: false } })
        if (!r.ok) return answer({ error: 'Couldn’t prepare that account. Try again.' }, 502)
      }
      const redirect_to = `https://${ETSY_HOST}/`
      let emailed = true, link: string | undefined
      let r = found?.confirmed ? null : await auth(`invite?redirect_to=${encodeURIComponent(redirect_to)}`, 'POST', { email })
      if (!r?.ok) {
        // Already has an account, or the hourly email limit is reached: hand back a link the owner can send himself
        emailed = false
        r = await auth('admin/generate_link', 'POST', { type: 'magiclink', email, redirect_to })
      }
      const user = (await r.json().catch(() => ({}))) as { id?: string; action_link?: string }
      if (!emailed) link = user.action_link
      if (!r.ok || !UUID.test(user.id || '') || (!emailed && !link)) return answer({ error: 'Couldn’t create the invite. Try again.' }, 502)
      await etsyDb(env, 'etsy_managers?on_conflict=user_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: user.id, email, can_edit: body.can_edit === true } })
      return answer({ ok: true, emailed, link })
    }

    const id = String(body.id || '')
    if (!UUID.test(id)) return answer({ error: 'Unknown manager.' }, 400)
    if (body.action === 'set_edit') {
      if (typeof body.can_edit !== 'boolean') return answer({ error: 'Choose view only or can edit.' }, 400)
      const rows = await etsyDb(env, `etsy_managers?user_id=eq.${id}`, { method: 'PATCH', body: { can_edit: body.can_edit } })
      return rows.length ? answer({ ok: true }) : answer({ error: 'Unknown manager.' }, 404)
    }
    if (body.action === 'remove') {
      // Their sign-in stays as an ordinary visitor account; access to the shop ends at once
      await etsyDb(env, `etsy_managers?user_id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' })
      return answer({ ok: true })
    }
    return answer({ error: 'Unknown action.' }, 400)
  } catch (e) {
    if (e instanceof EtsyError) return answer({ error: e.code === 'setup' ? 'The database needs migration 0019_etsy_managers.sql first.' : 'Couldn’t reach the database. Try again.' }, 503)
    throw e
  }
}
