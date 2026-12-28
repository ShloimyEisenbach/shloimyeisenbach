import { sha256, type Env } from '../_lib'
import { callbackUrl, ETSY_API, ETSY_SCOPES, etsyDb, EtsyError, etsyKeys, requestTokens, siteOrigin, tokenColumns } from '../_etsy'
import { COOKIE_ATTRS, STATE_COOKIE } from './admin-etsy'

/**
 * GET /api/etsy/callback: where Etsy sends the owner's browser after he approves (or declines).
 * The browser can't send its admin sign-in here, so the request is trusted only if its state matches
 * both this browser's cookie and an unused sign-in that an admin started in the last 10 minutes.
 * Always ends back on the settings page, with a short result word and never any detail from Etsy.
 */
type Result = 'connected' | 'declined' | 'expired' | EtsyError['code']

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const back = (result: Result) => new Response(null, { status: 303, headers: {
    location: `${siteOrigin(request, env)}/admin/settings?etsy=${result}`,
    'set-cookie': `${STATE_COOKIE}=; Max-Age=0; ${COOKIE_ATTRS}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
  } })
  const q = new URL(request.url).searchParams
  const state = q.get('state') || '', code = q.get('code') || ''
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)se_etsy=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1]
  if (!cookie || cookie !== state) return back('expired')

  try {
    // Deleting it as we read it means a sign-in can't be used twice
    const [started] = await etsyDb<{ verifier: string; expires_at: string }>(env, `etsy_sign_ins?state_hash=eq.${await sha256(state)}`, { method: 'DELETE' })
    if (!started || new Date(started.expires_at).getTime() < Date.now()) return back('expired')
    if (!code) return back(q.get('error') === 'access_denied' ? 'declined' : 'refused')
    const keys = etsyKeys(env)
    if (!keys) return back('keys')

    const t = await requestTokens({ grant_type: 'authorization_code', client_id: keys.keystring, redirect_uri: callbackUrl(request, env), code, code_verifier: started.verifier })
    const userId = Number(t.access_token.split('.')[0]) // Etsy puts the user's number in front of the token
    if (!Number.isSafeInteger(userId) || userId <= 0) return back('refused')

    const r = await fetch(`${ETSY_API}/users/${userId}/shops`, { signal: AbortSignal.timeout(8000), headers: { 'x-api-key': keys.apiKey, authorization: `Bearer ${t.access_token}` } }).catch(() => null)
    if (!r) return back('unavailable')
    if (r.status === 404) return back('no_shop')
    if (r.status === 401 || r.status === 403) return back('keys')
    if (!r.ok) return back('unavailable')
    const shop = (await r.json().catch(() => null)) as { shop_id?: number; shop_name?: string } | null
    if (!shop || !Number.isSafeInteger(shop.shop_id) || shop.shop_id! <= 0) return back('no_shop')

    const now = new Date().toISOString()
    await etsyDb(env, 'etsy_connection?on_conflict=id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: {
      id: 1, user_id: userId, shop_id: shop.shop_id, shop_name: String(shop.shop_name ?? '').slice(0, 200), scopes: t.scope || ETSY_SCOPES.join(' '), version: Date.now(), connected_at: now, ...tokenColumns(t),
    } })
    return back('connected')
  } catch (e) {
    if (e instanceof EtsyError) return back(e.code === 'reconnect' ? 'expired' : e.code)
    console.error('Etsy sign-in failed', e instanceof Error ? e.name : 'unknown')
    return back('unavailable')
  }
}
