import { authHeaders, json, supaUrl, type Env } from '../_lib'
import { TOOL_SLUGS } from '../../src/tools/slugs'

const PAGES = new Set(['home', 'about', 'projects', 'studio', 'ideas', 'lab', 'timeline', 'now', 'contact', 'tools', 'universe'])

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const b = await request.json().catch(() => null) as { kind?: string; key?: string } | null
  const ok = b && ((b.kind === 'tool' && (TOOL_SLUGS as readonly string[]).includes(b.key || '')) || (b.kind === 'page' && PAGES.has(b.key || '')))
  if (!ok) return new Response(null, { status: 204 })
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (url && key) {
    waitUntil(fetch(`${url}/rest/v1/rpc/track_usage`, {
      method: 'POST', headers: authHeaders(key),
      body: JSON.stringify({ p_kind: b!.kind, p_key: b!.key }),
    }).catch(() => {}))
  }
  return new Response(null, { status: 204 })
}
export const onRequest: PagesFunction<Env> = async () => json({ error: 'Method not allowed' }, 405)
