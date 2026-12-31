import { authHeaders, json, sha256, supaUrl, verifyHuman, type Env } from '../_lib'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const text = (v: unknown, max: number, lines = false) => (typeof v === 'string' ? v.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')
const count = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= 50 ? n : null }
const ERRORS: Record<string, [string, number]> = {
  gone: ['This page isn’t there anymore. Ask the family for a new link.', 404],
  closed: ['Replies are closed. Please contact the family.', 409],
  busy: ['Too many replies from this connection. Try again in an hour.', 429],
}

/** A guest's reply to an RSVP page. No account: the key made on the guest's own device lets them change it later. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return json({ error: 'Send JSON.' }, 415)
  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'Cross-site request refused.' }, 403)
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || typeof b.event !== 'string' || !UUID.test(b.event) || typeof b.key !== 'string' || !UUID.test(b.key)) return json({ error: 'Invalid request.' }, 400)
  if (b.website || Number(b.elapsed) < 1200) return json({ ok: true }) // spam traps
  const name = text(b.name, 80), status = b.status
  if (!name) return json({ error: 'Add your name.' }, 400)
  if (status !== 'yes' && status !== 'maybe' && status !== 'no') return json({ error: 'Choose if you’re coming.' }, 400)
  const people = status === 'no' ? [0, 0, 0] : [count(b.men), count(b.women), count(b.children)]
  if (people.some((n) => n === null)) return json({ error: 'Check the number of people.' }, 400)
  if (status === 'yes' && !people.some(Boolean)) return json({ error: 'Add how many are coming.' }, 400)
  if (!(await verifyHuman(env, b.token, request.headers.get('cf-connecting-ip')))) return json({ error: 'The “are you human” check didn’t pass. Refresh the page and try again.' }, 400)
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return json({ error: 'Replies aren’t available right now.' }, 503)
  const r = await fetch(`${url}/rest/v1/rpc/submit_rsvp`, {
    method: 'POST', headers: authHeaders(key),
    body: JSON.stringify({
      p_event: b.event, p_key: await sha256(b.key), p_name: name, p_status: status, p_men: people[0], p_women: people[1], p_children: people[2],
      p_phone: text(b.phone, 40), p_note: text(b.note, 500, true), p_ip_hash: await sha256(`${request.headers.get('cf-connecting-ip') || 'unknown'}|${key.slice(-16)}`),
    }),
  })
  if (!r.ok) return json({ error: 'Your reply didn’t go through. Try again in a moment.' }, 503)
  const res = (await r.json()) as { ok: boolean; error?: string }
  if (res.ok) return json({ ok: true })
  const [message, code] = ERRORS[res.error ?? ''] ?? ['Your reply didn’t go through.', 502]
  return json({ error: message }, code)
}
