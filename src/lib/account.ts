import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabaseConfig } from './supabase'

/**
 * Visitor accounts (Continue with Google). Separate from the admin login.
 * By default a sign-in lasts only for the current browser tab, so the next person on the same
 * device is signed out. "Keep me signed in on this device" opts in to remembering it.
 */
const REMEMBER = 'se:remember-me'
export const rememberMe = {
  get: () => { try { return localStorage.getItem(REMEMBER) === '1' } catch { return false } },
  set(on: boolean) {
    try {
      if (on) {
        localStorage.setItem(REMEMBER, '1')
        for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i)!; if (k.startsWith('se-visitor')) localStorage.setItem(k, sessionStorage.getItem(k)!) }
      } else {
        localStorage.removeItem(REMEMBER)
        for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i)!; if (k.startsWith('se-visitor')) { sessionStorage.setItem(k, localStorage.getItem(k)!); localStorage.removeItem(k) } }
      }
    } catch { /* */ }
  },
}
const storage = {
  getItem: (k: string) => { try { return sessionStorage.getItem(k) ?? (rememberMe.get() ? localStorage.getItem(k) : null) } catch { return null } },
  setItem: (k: string, v: string) => { try { (rememberMe.get() ? localStorage : sessionStorage).setItem(k, v) } catch { /* */ } },
  removeItem: (k: string) => { try { sessionStorage.removeItem(k); localStorage.removeItem(k) } catch { /* */ } },
}

let client: Promise<SupabaseClient | null> | null = null
export function visitorClient() {
  // Links from emails (invites, sign-in links) arrive as #access_token=…; Google sign-in arrives as ?code=….
  // Take email-link tokens out of the address bar first, then sign in with them.
  let fromEmail: { access_token: string; refresh_token: string } | null = null
  try {
    const h = new URLSearchParams(location.hash.slice(1))
    const at = h.get('access_token'), rt = h.get('refresh_token')
    if (at && rt) { fromEmail = { access_token: at, refresh_token: rt }; history.replaceState(history.state, '', location.pathname + location.search) }
  } catch { /* */ }
  client ??= supabaseConfig().then(async (c) => {
    if (!c) return null
    const x = createClient(c.url, c.key, {
      auth: { storageKey: 'se-visitor-auth', storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
    if (fromEmail) await x.auth.setSession(fromEmail).catch(() => {})
    return x
  })
  return client
}

export async function signInWithGoogle() {
  const c = await visitorClient()
  if (!c) throw new Error('Sign-in isn’t available right now.')
  const back = location.pathname + location.search
  const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + back } })
  if (error) throw error
}

export async function signOut() {
  const c = await visitorClient()
  await c?.auth.signOut({ scope: 'local' })
}

/** The signed-in visitor, if any. */
export function useVisitor() {
  const [state, setState] = useState<{ ready: boolean; user: User | null }>({ ready: false, user: null })
  useEffect(() => {
    let off = () => {}
    let alive = true
    visitorClient().then(async (c) => {
      if (!c || !alive) return setState({ ready: true, user: null })
      const { data } = await c.auth.getSession()
      if (alive) setState({ ready: true, user: data.session?.user ?? null })
      // Clean the one-time sign-in code out of the address bar
      if (new URLSearchParams(location.search).has('code')) {
        const u = new URL(location.href); u.searchParams.delete('code'); history.replaceState(history.state, '', u.pathname + u.search + u.hash)
      }
      const { data: sub } = c.auth.onAuthStateChange((_e, s) => { if (alive) setState({ ready: true, user: s?.user ?? null }) })
      off = () => sub.subscription.unsubscribe()
    })
    return () => { alive = false; off() }
  }, [])
  return state
}

export interface SavedItem { id: string; tool: string; name: string; data: Record<string, unknown>; updated_at: string }

async function c() {
  const x = await visitorClient()
  if (!x) throw new Error('Saving isn’t available right now.')
  return x
}
const friendly = (m: string) => (/data_check|octet_length|too large|payload/i.test(m) ? 'This is too big to save to your account (usually because of photos). Download it instead.' : m)

export const saved = {
  async list(tool?: string) {
    let q = (await c()).from('saved_items').select('id, tool, name, updated_at').order('updated_at', { ascending: false })
    if (tool) q = q.eq('tool', tool)
    const { data, error } = await q
    if (error) throw new Error(friendly(error.message))
    return (data ?? []) as Omit<SavedItem, 'data'>[]
  },
  async get(id: string) {
    const { data, error } = await (await c()).from('saved_items').select('id, tool, name, data, updated_at').eq('id', id).maybeSingle()
    if (error) throw new Error(friendly(error.message))
    return data as SavedItem | null
  },
  async save(item: { id?: string; tool: string; name: string; data: unknown }) {
    const x = await c()
    const row = { tool: item.tool, name: item.name.slice(0, 80) || 'Untitled', data: item.data }
    const { data, error } = item.id
      ? await x.from('saved_items').update(row).eq('id', item.id).select('id').single()
      : await x.from('saved_items').insert(row).select('id').single()
    if (error) throw new Error(friendly(error.message))
    return (data as { id: string }).id
  },
  async rename(id: string, name: string) {
    const { error } = await (await c()).from('saved_items').update({ name: name.slice(0, 80) }).eq('id', id)
    if (error) throw new Error(friendly(error.message))
  },
  async remove(id: string) {
    const { error } = await (await c()).from('saved_items').delete().eq('id', id)
    if (error) throw new Error(friendly(error.message))
  },
  async deleteAccount() {
    const x = await c()
    const { error } = await x.rpc('delete_my_account')
    if (error) throw new Error(error.message)
    await x.auth.signOut({ scope: 'local' })
  },
}
