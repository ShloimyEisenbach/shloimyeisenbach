import { anonKey, supaUrl, type Env } from './_lib'

export type EtsyRole = 'owner' | 'editor' | 'viewer'

export const bearer = (request: Request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')

/** Asks the database with the caller's own sign-in, so the answer can't be faked. */
async function ask(env: Env, token: string, fn: 'is_admin' | 'etsy_role'): Promise<unknown> {
  const r = await fetch(`${supaUrl(env)}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: anonKey(env), authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => null)
  return r?.ok ? r.json().catch(() => null) : null
}

/** Who is calling, for the edit log. Only use this after the database has accepted the same token: it isn't checked here. */
export function caller(token: string): { id: string | null; email: string } {
  try {
    const bytes = Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const c = JSON.parse(new TextDecoder().decode(bytes)) as { sub?: unknown; email?: unknown }
    return { id: typeof c.sub === 'string' ? c.sub : null, email: typeof c.email === 'string' ? c.email.slice(0, 254) : '' }
  } catch { return { id: null, email: '' } }
}

export const isOwner = async (env: Env, token: string) => (await ask(env, token, 'is_admin')) === true

/** The owner is checked first, so he keeps his access even before migration 0019 has been run. */
export async function etsyRole(env: Env, token: string): Promise<EtsyRole | null> {
  if (await isOwner(env, token)) return 'owner'
  const role = await ask(env, token, 'etsy_role')
  return role === 'editor' || role === 'viewer' ? role : null
}
