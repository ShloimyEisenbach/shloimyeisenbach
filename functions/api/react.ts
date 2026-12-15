import { anonKey, authHeaders, json, sha256, supaUrl, type Env } from '../_lib'

const TARGET = /^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$/

/** 👏 counts. GET ?t=article:slug,project:slug → { counts }. POST { target } → { count }. One clap per visitor per item. */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = supaUrl(env), key = anonKey(env)
  const targets = (new URL(request.url).searchParams.get('t') || '').split(',').filter((t) => TARGET.test(t)).slice(0, 40)
  if (!url || !key || !targets.length) return json({ counts: {} })
  const r = await fetch(`${url}/rest/v1/reactions?select=target,count&target=in.(${targets.map((t) => `"${t}"`).join(',')})`, { headers: authHeaders(key) })
  const rows = r.ok ? ((await r.json()) as { target: string; count: number }[]) : []
  return json({ counts: Object.fromEntries(rows.map((x) => [x.target, x.count])) }, 200, { 'cache-control': 'public, max-age=30' })
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const url = supaUrl(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  const body = (await request.json().catch(() => ({}))) as { target?: string }
  if (!body.target || !TARGET.test(body.target)) return json({ error: 'Unknown item.' }, 400)
  if (!url || !secret) return json({ error: 'Not available.' }, 503)
  // Anonymous: a one-way fingerprint of the connection, never stored as an IP
  const voter = await sha256(`${request.headers.get('cf-connecting-ip') || ''}|${request.headers.get('user-agent') || ''}|${secret.slice(-16)}`)
  const r = await fetch(`${url}/rest/v1/rpc/react`, { method: 'POST', headers: authHeaders(secret), body: JSON.stringify({ p_target: body.target, p_voter: voter }) })
  if (!r.ok) return json({ error: 'Couldn’t save that.' }, 502)
  return json({ count: await r.json() })
}
