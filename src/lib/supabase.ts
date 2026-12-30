import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { supabaseConfig } from './supabaseConfig'

export { supabaseConfig }

export const MEDIA_BUCKET = 'media'

let client: SupabaseClient | null = null

export async function initSupabase(): Promise<SupabaseClient | null> {
  if (client) return client
  const c = await supabaseConfig()
  if (!c) return null
  // The admin signs in with a password only, so it never reads sign-in data from the address bar.
  client = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'se-admin-auth', detectSessionInUrl: false } })
  return client
}

/** The initialised client. Only call after initSupabase() resolved (the admin gate guarantees this). */
export const sb = (): SupabaseClient => {
  if (!client) throw new Error('Supabase is not connected yet.')
  return client
}
