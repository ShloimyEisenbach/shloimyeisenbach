import { getBundle, withSecurity, type Env } from '../_lib'

const WEEK = 604800, MAX = 8e6

/**
 * The covers of published work that are kept on YouTube or Google Drive, sent from this site and kept at the edge.
 * Only pictures the published content uses are copied. Everything else, and any failure, goes to the original address.
 */
export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const q = new URL(request.url).searchParams, w = q.get('w') === '640' ? 640 : 1600
  const y = /^[\w-]{11}$/.exec(q.get('y') || '')?.[0], d = /^[\w-]{10,80}$/.exec(q.get('d') || '')?.[0]
  if (!y && !d) return new Response('Not found', { status: 404 })
  // YouTube has the large picture only for some videos, and answers 404 for the others
  const from = d ? [`https://lh3.googleusercontent.com/d/${d}=w${w}`] : [...(w === 640 ? [] : [`https://i.ytimg.com/vi/${y}/maxresdefault.jpg`]), `https://i.ytimg.com/vi/${y}/hqdefault.jpg`]
  const cache = (caches as any).default as Cache, key = new Request(`https://cache.internal/cover-v1/${d ? 'd' : 'y'}/${d ?? y}/${w}`)
  const hit = await cache.match(key)
  if (hit) return hit
  const original = () => withSecurity(new Response(null, { status: 302, headers: { location: from[from.length - 1], 'cache-control': 'public, max-age=60' } }))
  const used = JSON.stringify((await getBundle(env, { waitUntil })) ?? '')
  if (!used.includes((d ?? y)!)) return original()
  for (const url of from) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) }), type = r.headers.get('content-type') || ''
      if (!r.ok || !/^image\/(jpeg|png|webp|avif|gif)\b/.test(type)) continue
      const body = await r.arrayBuffer()
      if (!body.byteLength || body.byteLength > MAX) continue
      const res = withSecurity(new Response(body, { headers: { 'content-type': type, 'cache-control': `public, max-age=${WEEK}` } }))
      waitUntil(cache.put(key, res.clone()))
      return res
    } catch { /* try the next one */ }
  }
  return original()
}
