import { anonKey, json, sha256, supaUrl, type Env } from '../_lib'
import { runEtsySync } from '../_etsy-sync'
import { afterEtsySync } from '../_etsy-after-sync'
import { updateListing } from '../_etsy-listings'
import { bearer, caller, etsyRole } from '../_etsy-role'
import { authorizeUrl, callbackUrl, etsyDb, EtsyError, etsyKeys, getEtsyAccess, pkceChallenge, randomToken, readConnection, siteOrigin } from '../_etsy'

/**
 * POST /api/admin/etsy: { action: 'status' | 'connect' | 'disconnect' | 'update_listing' | 'sync' }. The caller's own sign-in token
 * is checked by the database. Tokens and keys are never part of an answer. Etsy managers may use 'status', and
 * 'update_listing' if the owner lets them edit; the rest is for the owner. The dashboard calls the same handler at
 * /api/etsy/shop, because refusals under /api/admin/ count as break-in attempts (afterAdmin in _guard.ts).
 * "sync" copies the next part of the shop; the page repeats it until `done`. How often it may ask Etsy is decided in _etsy-sync.ts.
 * "connect" returns Etsy's sign-in address; Etsy then sends the browser to /api/etsy/callback (etsy-callback.ts).
 */
export const STATE_COOKIE = 'se_etsy'
export const COOKIE_ATTRS = 'Path=/api/etsy/callback; HttpOnly; Secure; SameSite=Lax'
const MINUTES = 10

const MESSAGE: Partial<Record<EtsyError['code'], string>> = {
  setup: 'The database needs migration 0017_etsy_connection.sql first.',
  database: 'Couldn’t reach the database. Try again.',
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const url = supaUrl(env), anon = anonKey(env)
  if (!url || !anon || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'The server isn’t configured.' }, 503)
  const token = bearer(request)
  if (!token) return json({ error: 'Sign in again.' }, 401)
  const role = await etsyRole(env, token)
  if (!role) return json({ error: 'Not allowed.' }, 403)

  const body = ((await request.json().catch(() => null)) ?? {}) as { action?: string }
  const { action } = body
  if (role !== 'owner' && action !== 'status' && action !== 'update_listing') return json({ error: 'Only the owner can do this.' }, 403)
  if (role === 'viewer' && action === 'update_listing') return json({ error: 'You can look at listings but not change them. Ask the owner for edit access.' }, 403)
  const keys = etsyKeys(env)
  const answer = (data: unknown, status = 200, headers: Record<string, string> = {}) => json(data, status, { 'cache-control': 'no-store', ...headers })
  try {
    if (action === 'status') {
      if (role !== 'owner') {
        const row = await readConnection(env).catch((e) => { if (e instanceof EtsyError && e.code === 'setup') return null; throw e })
        return answer({ role, connected: !!row, shop_name: row?.shop_name ?? '', needs_reconnect: !!row && (row.needs_reconnect || new Date(row.refresh_expires_at).getTime() < Date.now()) })
      }
      const base = { role, configured: !!keys, callback_url: callbackUrl(request, env) }
      // Renews the sign-in if it's due, so opening this page keeps the connection alive. A failure shows in the row read next.
      if (keys) await getEtsyAccess(env).catch(() => {})
      const row = await readConnection(env).catch((e) => { if (e instanceof EtsyError && e.code === 'setup') return 'setup' as const; throw e })
      if (row === 'setup') return answer({ ...base, database_ready: false, connected: false })
      if (!row) return answer({ ...base, database_ready: true, connected: false })
      return answer({
        ...base, database_ready: true, connected: true, shop_id: row.shop_id, shop_name: row.shop_name, scopes: row.scopes.split(' ').filter(Boolean), connected_at: row.connected_at,
        needs_reconnect: row.needs_reconnect || new Date(row.refresh_expires_at).getTime() < Date.now(),
      })
    }

    if (action === 'connect') {
      if (!keys) return answer({ error: 'Add ETSY_KEYSTRING and ETSY_SHARED_SECRET in Cloudflare first.' }, 409)
      // Etsy returns to the main address, and the cookie below only exists on the address it was set on
      const site = siteOrigin(request, env)
      if (new URL(request.url).origin !== site) return answer({ error: `Open the admin at ${site}/admin/settings to connect Etsy.` }, 409)
      const state = randomToken(), verifier = randomToken()
      await etsyDb(env, `etsy_sign_ins?expires_at=lt.${new Date().toISOString()}`, { method: 'DELETE', prefer: 'return=minimal' })
      await etsyDb(env, 'etsy_sign_ins', { method: 'POST', prefer: 'return=minimal', body: { state_hash: await sha256(state), verifier, expires_at: new Date(Date.now() + MINUTES * 60_000).toISOString() } })
      return answer({ url: authorizeUrl({ keystring: keys.keystring, redirect: callbackUrl(request, env), state, challenge: await pkceChallenge(verifier) }) }, 200, { 'set-cookie': `${STATE_COOKIE}=${state}; Max-Age=${MINUTES * 60}; ${COOKIE_ATTRS}` })
    }

    if (action === 'update_listing') {
      const r = await updateListing(env, body, { ...caller(token), owner: role === 'owner' })
      if (r.body.listing) {
        // Keep the synced copy in step, also when a refusal brought back newer values. If this fails, the next sync puts it right, and the change is already on Etsy.
        const { listing_id, title, state, quantity, price } = r.body.listing
        await etsyDb(env, `etsy_listings?listing_id=eq.${listing_id}`, { method: 'PATCH', prefer: 'return=minimal', body: { title, state, quantity, price } }).catch(() => {})
      }
      return answer(r.body, r.status)
    }

    if (action === 'sync') {
      const run = runEtsySync(env, undefined, true).then(async (r) => { if (r.state === 'ran' || r.state === 'recent') await afterEtsySync(env, r); return r })
      waitUntil?.(run.then(() => {}, () => {})) // finish and release the run even if the page is closed
      const r = await run
      if (r.state === 'not_connected') return answer({ error: 'Connect your Etsy shop in Site settings first.' }, 409)
      if (r.state === 'failed') return answer({ error: r.error }, 503)
      if (r.state === 'busy') return answer({ busy: true })
      if (r.state === 'recent') return answer({ recent: true, wait: r.wait })
      if (r.errors.length) return answer({ error: r.errors.join(' ') }, 502)
      return answer({ done: r.complete, orders: r.orders, listings: r.listings })
    }

    if (action === 'disconnect') {
      await etsyDb(env, 'etsy_connection?id=eq.1', { method: 'DELETE', prefer: 'return=minimal' })
      // Also remove the orders and listings the sync copied. "setup" means migration 0018 isn't there, so nothing was copied.
      await etsyDb(env, 'rpc/etsy_clear_synced', { method: 'POST', body: {} }).catch((e) => { if (!(e instanceof EtsyError && e.code === 'setup')) throw e })
      return answer({ ok: true })
    }
    return answer({ error: 'Unknown action.' }, 400)
  } catch (e) {
    if (e instanceof EtsyError) return answer({ error: MESSAGE[e.code] ?? 'That didn’t work. Try again.' }, 503)
    throw e
  }
}
