import { adsExpiry, adsProfiles, AmazonError, CALLBACK, connection, requestToken, saveConnection } from '../_amazon'
import { etsyDb } from '../_etsy'
import { sha256, type Env } from '../_lib'
import { AMAZON_COOKIE, AMAZON_COOKIE_ATTRS } from './amazon'

/**
 * GET /api/amazon/callback: where Amazon sends the owner's browser after approving Amazon Ads. The browser can't send its
 * sign-in here, so the request counts only if its state matches this browser's cookie and an unused sign-in from the last 10 minutes.
 */
type Result = 'connected' | 'choose' | 'declined' | 'expired' | 'keys' | 'none' | 'unavailable'

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const back = (r: Result) => new Response(null, { status: 303, headers: { location: `${new URL(CALLBACK).origin}/?shop=amazon&setup=${r}`, 'set-cookie': `${AMAZON_COOKIE}=; Max-Age=0; ${AMAZON_COOKIE_ATTRS}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } })
  const q = new URL(request.url).searchParams, state = q.get('state') || '', code = q.get('code') || ''
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)se_amazon=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1]
  if (!cookie || cookie !== state) return back('expired')
  try {
    const [started] = await etsyDb<{ expires_at: string }>(env, `amazon_sign_ins?state_hash=eq.${await sha256(state)}`, { method: 'DELETE' })
    if (!started || Date.parse(started.expires_at) < Date.now()) return back('expired')
    if (!code) return back('declined')
    const c = await connection(env, 'ads')
    if (!c) return back('expired')
    const t = await requestToken('ads', { grant_type: 'authorization_code', code, redirect_uri: CALLBACK, client_id: c.client_id, client_secret: c.client_secret })
    if (!t.refresh_token) return back('unavailable')
    await saveConnection(env, { ...c, refresh_token: t.refresh_token, refresh_expires_at: adsExpiry(), access_token: t.access_token, access_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), needs_reconnect: false })
    const list = await adsProfiles(env) // a real request, so "connected" means Amazon answered
    if (!list.length) return back('none')
    await etsyDb(env, 'amazon_sync?source=eq.ads', { method: 'PATCH', prefer: 'return=minimal', body: { verified_at: new Date().toISOString(), last_error: null, state: 'idle', run_day: null, job: {}, tries: 0, next_try_at: null } })
    const keep = list.find((p) => p.id === c.account_id) ?? (list.length === 1 ? list[0] : null)
    await etsyDb(env, 'amazon_connection?kind=eq.ads', { method: 'PATCH', prefer: 'return=minimal', body: { account_id: keep?.id ?? null, account_name: keep?.name ?? null } })
    return back(keep ? 'connected' : 'choose')
  } catch (e) {
    if (e instanceof AmazonError) return back(e.code === 'keys' || e.code === 'role' ? 'keys' : e.code === 'connect' ? 'expired' : 'unavailable')
    console.error('Amazon Ads sign-in failed', e instanceof Error ? e.name : 'unknown')
    return back('unavailable')
  }
}
