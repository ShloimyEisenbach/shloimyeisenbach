import { getBundle, json, type Env } from '../_lib'

export const onRequestGet: PagesFunction<Env> = async ({ env, waitUntil }) => {
  const b = await getBundle(env, { waitUntil })
  if (!b) return json({ error: 'Content service unavailable' }, 503, { 'cache-control': 'no-store' })
  return json(b, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' })
}
