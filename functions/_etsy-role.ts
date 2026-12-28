import { anonKey, supaUrl, type Env } from './_lib'

export type EtsyRole = 'owner' | 'editor' | 'viewer'

export const bearer = (request: Request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')

/** Asks the database with the caller's own sign-in, so the answer can't be faked. */
async function ask(env: Env, token: string, fn: 'is_admin' | 'etsy_role'): Promise<unknown> {
  const r = await fetch(`${supaUrl(env)}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: anonKey(env), authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => null)
  return r?.ok ? r.json().catch(() => null) : null
}

export const isOwner = async (env: Env, token: string) => (await ask(env, token, 'is_admin')) === true

/** The owner is checked first, so he keeps his access even before migration 0019 has been run. */
export async function etsyRole(env: Env, token: string): Promise<EtsyRole | null> {
  if (await isOwner(env, token)) return 'owner'
  const role = await ask(env, token, 'etsy_role')
  return role === 'editor' || role === 'viewer' ? role : null
}
