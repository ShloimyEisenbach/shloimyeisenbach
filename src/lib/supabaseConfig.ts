/**
 * Where Supabase is. Kept apart from the client library, so public pages don't download it. The public URL and anon key come from build-time
 * VITE_ variables when present, otherwise from /api/config (served by the Worker from its
 * runtime variables), so the site works whether keys are set at build time or run time.
 */
let cfg: Promise<{ url: string; key: string } | null> | null = null
/** Public Supabase URL and anon key (safe to expose), from build-time variables or /api/config. */
export function supabaseConfig() {
  cfg ??= (async () => {
  let url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  let key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) {
    try {
      const r = await fetch('/api/config', { headers: { accept: 'application/json' } })
      if (r.ok) { const j = await r.json(); url = j.supabaseUrl; key = j.supabaseAnonKey }
    } catch { /* offline */ }
  }
  if (!url || !key || url.includes('YOUR-PROJECT')) return null
  return { url, key }
  })()
  return cfg
}

