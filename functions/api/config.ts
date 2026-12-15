import { anonKey, json, supaUrl, type Env } from '../_lib'

/** Public connection details for the admin (the anon key is designed to be public; RLS protects the data). */
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const url = supaUrl(env), key = anonKey(env)
  if (!url || !key) return json({ error: 'Supabase is not configured' }, 503, { 'cache-control': 'no-store' })
  // The Google client ID is public by design (it only identifies the app; sign-in happens at Google)
  return json({ supabaseUrl: url, supabaseAnonKey: key, googleClientId: env.GOOGLE_CLIENT_ID || null, turnstileSiteKey: env.TURNSTILE_SITE_KEY || null }, 200, { 'cache-control': 'public, max-age=300' })
}
