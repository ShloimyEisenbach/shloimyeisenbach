import { authHeaders, json, sha256, supaUrl, type Env } from '../_lib'

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return json({ error: 'Send JSON.' }, 415)
  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'Cross-site request refused.' }, 403)
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return json({ error: 'Invalid request.' }, 400)
  const name = String(body.name ?? '').trim().slice(0, 120)
  const email = String(body.email ?? '').trim().slice(0, 200)
  const topic = String(body.topic ?? 'general').replace(/[^a-z-]/g, '').slice(0, 40) || 'general'
  const message = String(body.message ?? '').trim().slice(0, 5000)
  // Spam traps: hidden field filled, or submitted faster than a human can type
  if (body.website || Number(body.elapsed) < 2500) return json({ ok: true })
  if (!name) return json({ error: 'Add your name.' }, 400)
  if (!EMAIL.test(email)) return json({ error: 'That email address doesn’t look right.' }, 400)
  if (message.length < 10) return json({ error: 'Write at least 10 characters.' }, 400)
  if ((message.match(/https?:\/\//g) || []).length > 3) return json({ error: 'Too many links in the message.' }, 400)

  if (env.TURNSTILE_SECRET_KEY) {
    const fd = new FormData()
    fd.append('secret', env.TURNSTILE_SECRET_KEY)
    fd.append('response', String(body.token || ''))
    fd.append('remoteip', request.headers.get('cf-connecting-ip') || '')
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }).then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }))
    if (!v.success) return json({ error: 'Verification failed. Refresh the page and try again.' }, 400)
  }
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return json({ error: 'The message service isn’t set up yet.' }, 503)
  const ipHash = await sha256((request.headers.get('cf-connecting-ip') || 'unknown') + '|' + key.slice(-16))
  const r = await fetch(`${url}/rest/v1/rpc/submit_contact`, {
    method: 'POST',
    headers: authHeaders(key),
    body: JSON.stringify({ p_name: name, p_email: email, p_topic: topic, p_message: message, p_ip_hash: ipHash }),
  })
  if (!r.ok) return json({ error: 'The message service is busy. Try again later.' }, 503)
  const res = await r.json() as { ok: boolean; error?: string }
  return res.ok ? json({ ok: true }) : json({ error: res.error }, 429)
}
