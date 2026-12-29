import { adsProfiles, adsSignIn, AmazonError, CALLBACK, checkSales, connection, getAccess, saveConnection, type Kind } from '../_amazon'
import { SOURCES, stepAmazon, type Source } from '../_amazon-sync'
import { etsyDb, EtsyError, randomToken } from '../_etsy'
import { bearer, isOwner } from '../_etsy-role'
import { anonKey, json, sha256, supaUrl, type Env } from '../_lib'
import { isEtsyHost } from '../../src/lib/etsyHost'

/**
 * POST /api/amazon: the Nestl dashboard's setup screen, for the owner only.
 * { action: 'status' | 'seller' | 'ads' | 'profile' | 'check' | 'sync' | 'step' | 'disconnect' }.
 * Keys come in here and are never sent back. Every check is a real request to Amazon.
 */
export const AMAZON_COOKIE = 'se_amazon'
export const AMAZON_COOKIE_ATTRS = 'Path=/api/amazon/callback; HttpOnly; Secure; SameSite=Lax'
const MINUTES = 10

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const answer = (data: unknown, status = 200, headers: Record<string, string> = {}) => json(data, status, { 'cache-control': 'no-store', ...headers })
  if (!supaUrl(env) || !anonKey(env) || !env.SUPABASE_SERVICE_ROLE_KEY) return answer({ error: 'The server isn’t configured.' }, 503)
  const token = bearer(request)
  if (!token) return answer({ error: 'Sign in again.' }, 401)
  if (!(await isOwner(env, token))) return answer({ error: 'Only the owner can do this.' }, 403)
  const b = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const text = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '')
  const source = SOURCES.find((s) => s === b.source) as Source | undefined
  /** Records whether a real request worked, for the setup screen. */
  const verified = async (s: Source, run: () => Promise<unknown>) => {
    try { await run(); await etsyDb(env, `amazon_sync?source=eq.${s}`, { method: 'PATCH', prefer: 'return=minimal', body: { verified_at: new Date().toISOString(), last_error: null } }); return null }
    catch (e) {
      if (!(e instanceof AmazonError)) throw e
      await etsyDb(env, `amazon_sync?source=eq.${s}`, { method: 'PATCH', prefer: 'return=minimal', body: { verified_at: null, last_error: e.message } })
      return e.message
    }
  }
  const reset = (list: Source[]) => etsyDb(env, `amazon_sync?source=in.(${list.join(',')})`, { method: 'PATCH', prefer: 'return=minimal', body: { state: 'idle', run_day: null, job: {}, tries: 0, next_try_at: null, verified_at: null, last_error: null, note: null, lease: null, lease_until: null } })

  try {
    if (b.action === 'status') {
      const [seller, ads] = await Promise.all((['seller', 'ads'] as Kind[]).map((k) => connection(env, k)))
      const show = (c: typeof seller) => c && { connected: !!c.refresh_token, needs_reconnect: c.needs_reconnect, account: c.account_name, has_account: !!c.account_id, expires_at: c.refresh_expires_at, client_id_end: c.client_id.slice(-6) }
      return answer({ callback_url: CALLBACK, seller: show(seller), ads: show(ads) })
    }
    if (b.action === 'seller') {
      const client_id = text('client_id'), client_secret = text('client_secret'), refresh_token = text('refresh_token')
      if (!/^amzn1\.application-oa2-client\.\w+$/.test(client_id)) return answer({ error: 'The client ID should start with amzn1.application-oa2-client.' }, 422)
      if (client_secret.length < 20) return answer({ error: 'Paste the whole client secret.' }, 422)
      if (!refresh_token.startsWith('Atzr|')) return answer({ error: 'The refresh token should start with Atzr|' }, 422)
      await saveConnection(env, { kind: 'seller', client_id, client_secret, refresh_token, refresh_expires_at: null, access_token: null, access_expires_at: null, account_id: null, account_name: null, needs_reconnect: false })
      await reset(['sales', 'prices'])
      const error = await verified('sales', () => checkSales(env))
      return answer({ ok: !error, error })
    }
    if (b.action === 'ads') {
      if (!isEtsyHost(new URL(request.url).hostname)) return answer({ error: `Open ${new URL(CALLBACK).origin} to authorize Amazon Ads.` }, 409)
      const old = await connection(env, 'ads')
      const client_id = text('client_id') || old?.client_id || '', client_secret = text('client_secret') || old?.client_secret || ''
      if (!/^amzn1\.application-oa2-client\.\w+$/.test(client_id)) return answer({ error: 'The client ID should start with amzn1.application-oa2-client.' }, 422)
      if (client_secret.length < 20) return answer({ error: 'Paste the whole client secret.' }, 422)
      if (!old || old.client_id !== client_id || old.client_secret !== client_secret) {
        await saveConnection(env, { kind: 'ads', client_id, client_secret, refresh_token: null, refresh_expires_at: null, access_token: null, access_expires_at: null, account_id: null, account_name: null, needs_reconnect: false })
        await reset(['ads'])
      }
      const state = randomToken()
      await etsyDb(env, `amazon_sign_ins?expires_at=lt.${new Date().toISOString()}`, { method: 'DELETE', prefer: 'return=minimal' })
      await etsyDb(env, 'amazon_sign_ins', { method: 'POST', prefer: 'return=minimal', body: { state_hash: await sha256(state), expires_at: new Date(Date.now() + MINUTES * 60_000).toISOString() } })
      return answer({ url: adsSignIn(client_id, state) }, 200, { 'set-cookie': `${AMAZON_COOKIE}=${state}; Max-Age=${MINUTES * 60}; ${AMAZON_COOKIE_ATTRS}` })
    }
    if (b.action === 'profiles') return answer({ profiles: await adsProfiles(env) })
    if (b.action === 'profile') {
      const p = (await adsProfiles(env)).find((x) => x.id === text('id'))
      if (!p) return answer({ error: 'That advertising account isn’t available to this login.' }, 422)
      await getAccess(env, 'ads')
      await etsyDb(env, 'amazon_connection?kind=eq.ads', { method: 'PATCH', prefer: 'return=minimal', body: { account_id: p.id, account_name: p.name } })
      await reset(['ads'])
      return answer({ ok: true })
    }
    if (b.action === 'check' && source) {
      if (source === 'prices') { await stepAmazon(env, 'prices', Date.now(), true); return answer({ ok: true }) } // one request, and its prices are worth keeping
      const error = await verified(source, () => (source === 'sales' ? checkSales(env) : adsProfiles(env)))
      return answer({ ok: !error, error })
    }
    // "sync" starts one source again; the page then repeats "step" while it is open. The timer finishes the rest.
    if ((b.action === 'sync' || b.action === 'step') && source) { await stepAmazon(env, source, Date.now(), b.action === 'sync'); return answer({ ok: true }) }
    if (b.action === 'disconnect' && (b.kind === 'seller' || b.kind === 'ads')) {
      await etsyDb(env, `amazon_connection?kind=eq.${b.kind}`, { method: 'DELETE', prefer: 'return=minimal' })
      await reset(b.kind === 'seller' ? ['sales', 'prices'] : ['ads'])
      return answer({ ok: true })
    }
    return answer({ error: 'Unknown action.' }, 400)
  } catch (e) {
    if (e instanceof AmazonError) return answer({ error: e.message }, 502)
    if (e instanceof EtsyError) return answer({ error: e.code === 'setup' ? 'The database needs migration 0028_amazon.sql first.' : 'Couldn’t reach the database. Try again.' }, 503)
    throw e
  }
}
