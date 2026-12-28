import { json, type Env } from '../_lib'
import { instagramPermalink, instagramRef } from '../../src/lib/instagram-url'

/**
 * Checks that an Instagram link is a public post or Reel, for the admin. Uses Meta's free oEmbed
 * endpoint, which since June 2026 needs no access token. Instagram doesn't share the caption or a
 * title, so the admin types its own title and keywords.
 */
export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const raw = new URL(request.url).searchParams.get('url') || ''
  const ref = instagramRef(raw)
  if (!ref) return json({ error: 'Not an Instagram post or Reel link' }, 400)
  const permalink = instagramPermalink(raw)!
  const cache = (caches as any).default as Cache
  const key = new Request(`https://cache.internal/ig/${ref.kind}/${ref.code}`)
  const hit = await cache.match(key)
  if (hit) return hit
  const base = { id: ref.code, kind: ref.kind, url: permalink, vertical: ref.kind !== 'p' }
  let res: Response
  try {
    const r = await fetch(`https://graph.facebook.com/v25.0/instagram_oembed?omitscript=true&url=${encodeURIComponent(permalink)}`, { headers: { accept: 'application/json' } })
    if (r.ok) {
      const d = await r.json() as { author_name?: string }
      res = json({ ...base, account: d.author_name ?? null, checked: true }, 200, { 'cache-control': 'public, max-age=86400' })
      await cache.put(key, res.clone())
      return res
    }
    // Instagram answers 4xx for private, deleted or mistyped posts
    if (r.status >= 400 && r.status < 500 && r.status !== 429) return json({ error: 'Instagram can’t show this post. Check the link, and that the post and account are public.' }, 422)
  } catch { /* Instagram unreachable: allow it, the player will try */ }
  return json({ ...base, account: null, checked: false })
}
