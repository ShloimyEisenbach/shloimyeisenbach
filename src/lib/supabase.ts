import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key && !url.includes('YOUR-PROJECT'))

/** Anon client. All writes are enforced server-side by Row Level Security (admin only). */
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'se-admin-auth' } })
  : null

export const MEDIA_BUCKET = 'media'
