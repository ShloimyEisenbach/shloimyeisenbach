import { json, type Env } from '../_lib'

const ID = /^[\w-]{11}$/
export function youtubeId(raw: string): string | null {
  try {
    const u = new URL(raw.trim())
    const host = u.hostname.replace(/^(www|m|music)\./, '')
    if (host === 'youtu.be') return ID.test(u.pathname.slice(1, 12)) ? u.pathname.slice(1, 12) : null
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null
    const v = u.searchParams.get('v')
    if (v && ID.test(v)) return v
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{11})/)
    return m ? m[2] : null
  } catch { return null }
}

/**
 * Title, channel and shape of a public YouTube video, for the admin's bulk import.
 * Uses YouTube's free oEmbed endpoint (no API key) and checks whether the video is a Short.
 */
export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const url = new URL(request.url).searchParams.get('url') || ''
  const id = youtubeId(url)
  if (!id) return json({ error: 'Not a YouTube video link' }, 400)
  const cache = (caches as any).default as Cache
  const key = new Request(`https://cache.internal/yt/${id}`)
  const hit = await cache.match(key)
  if (hit) return hit
  const [oe, shortRes] = await Promise.all([
    fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`),
    // A Short answers 200 on /shorts/<id>; a regular video redirects to /watch
    fetch(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual' }).catch(() => null),
  ])
  if (oe.status === 401 || oe.status === 403) return json({ error: 'This video is private or embedding is turned off. Set it to Public or Unlisted and allow embedding.' }, 422)
  if (!oe.ok) return json({ error: 'Video not found' }, 404)
  const d = await oe.json() as { title: string; author_name: string; width: number; height: number }
  const vertical = (shortRes?.status === 200) || (d.width > 0 && d.height > d.width)
  const res = json({
    id, title: d.title, channel: d.author_name, vertical,
    url: vertical ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  }, 200, { 'cache-control': 'public, max-age=86400' })
  await cache.put(key, res.clone())
  return res
}
