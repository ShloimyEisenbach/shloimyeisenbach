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
    if (at && rt) {
      fromEmail = { access_token: at, refresh_token: rt }
      // Invite → finish sign-up; password reset → choose a new password
      const kind = h.get('type')
      if (kind === 'invite' || kind === 'recovery') sessionStorage.setItem('se:auth-step', kind)
      history.replaceState(history.state, '', location.pathname + location.search)
    } else if (h.get('error_description')) {
      sessionStorage.setItem('se:auth-error', h.get('error_code') === 'otp_expired' ? 'That link has expired or was already used. Ask for a new one.' : h.get('error_description')!)
      history.replaceState(history.state, '', location.pathname + location.search)
    }
  } catch { /* */ }
  client ??= supabaseConfig().then(async (c) => {
    if (!c) return null
    const x = createClient(c.url, c.key, {
      auth: { storageKey: 'se-visitor-auth', storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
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

/** What an account still needs before it is finished. Google accounts need a password too, so they also work without Google. */
export function missingDetails(user: Pick<User, 'user_metadata'>) {
  const m = user.user_metadata as { full_name?: string; name?: string; phone?: string; has_password?: boolean }
  return { name: !(m.full_name || m.name), phone: !m.phone, password: !m.has_password }
}
export const accountReady = (user: Pick<User, 'user_metadata'>) => !Object.values(missingDetails(user)).some(Boolean)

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
      const { data: sub } = c.auth.onAuthStateChange((_e, s) => { if (alive) setState({ ready: true, user: s?.user ?? null }); dispatchEvent(new Event('se:auth')) })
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

/** Email + password sign-in for invited visitors. */
export async function signInWithEmail(email: string, password: string, captchaToken?: string) {
  const c = await visitorClient()
  if (!c) throw new Error('Sign-in isn’t available right now.')
  const { error } = await c.auth.signInWithPassword({ email, password, options: captchaToken ? { captchaToken } : undefined })
  if (error) throw new Error(/not confirmed/i.test(error.message) ? 'NOT_CONFIRMED' : /invalid/i.test(error.message) ? 'Email or password is incorrect.' : /captcha/i.test(error.message) ? 'The “are you human” check failed. Try again.' : error.message)
}

/** Emails a link to choose a new password. */
export async function sendPasswordLink(email: string, captchaToken?: string) {
  const c = await visitorClient()
  if (!c) throw new Error('This isn’t available right now.')
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/account', captchaToken })
  if (error) throw new Error(error.message)
}

/** Saves the visitor's name and/or password (finishing an invite, or resetting a password). */
export async function updateProfile(p: { name?: string; phone?: string; password?: string }) {
  const c = await visitorClient()
  if (!c) throw new Error('This isn’t available right now.')
  const { error } = await c.auth.updateUser({ ...(p.password ? { password: p.password } : {}), ...(p.name || p.phone || p.password ? { data: { ...(p.name ? { full_name: p.name } : {}), ...(p.phone ? { phone: p.phone } : {}), ...(p.password ? { has_password: true } : {}) } } : {}) })
  if (error) throw new Error(/aal2/i.test(error.message) ? 'NEED_CODE' : /should be different/i.test(error.message) ? 'Choose a password you haven’t used here before.' : /weak|at least/i.test(error.message) ? 'Choose a longer password (at least 8 characters).' : error.message)
}

/** True when this account has a login code (authenticator app) that must be entered before changing the password. */
export async function needsLoginCode() {
  const c = await visitorClient()
  if (!c) return false
  const { data } = await c.auth.mfa.getAuthenticatorAssuranceLevel()
  return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}

/** Checks the 6-digit code from the authenticator app for this session. */
export async function verifyLoginCode(code: string) {
  const c = await visitorClient()
  if (!c) throw new Error('This isn’t available right now.')
  const { data } = await c.auth.mfa.listFactors()
  const f = data?.totp?.find((x) => x.status === 'verified')
  if (!f) throw new Error('No authenticator app is set up for this account.')
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: f.id, code })
  if (error) throw new Error('That code didn’t work. Check your authenticator app and try again.')
}

export const authStep = {
  get: () => { try { return sessionStorage.getItem('se:auth-step') as 'invite' | 'recovery' | null } catch { return null } },
  clear: () => { try { sessionStorage.removeItem('se:auth-step') } catch { /* */ } },
  error: () => { try { const e = sessionStorage.getItem('se:auth-error'); sessionStorage.removeItem('se:auth-error'); return e } catch { return null } },
}

/** Create an account with email; Supabase emails a confirmation link that opens /account. */
export async function signUpWithEmail(p: { email: string; password: string; name: string; phone: string; captchaToken?: string }) {
  const c = await visitorClient()
  if (!c) throw new Error('Sign-up isn’t available right now.')
  const { data, error } = await c.auth.signUp({
    email: p.email, password: p.password,
    options: { emailRedirectTo: location.origin + '/account' + location.search, captchaToken: p.captchaToken, data: { full_name: p.name, phone: p.phone, has_password: true } },
  })
  if (error) throw new Error(/registered|exists/i.test(error.message) ? 'There’s already an account with that email. Sign in instead.' : /weak|at least/i.test(error.message) ? 'Choose a longer password (at least 8 characters).' : /captcha/i.test(error.message) ? 'The “are you human” check failed. Try again.' : /not allowed|disabled/i.test(error.message) ? 'New sign-ups are closed right now.' : error.message)
  // Supabase hides existing emails: an empty identities list means the email is taken
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('There’s already an account with that email. Sign in instead.')
  return { confirmed: !!data.session }
}

/** Finishes "Sign in with Google" from Google's own button (no redirect through the database address). */
export async function signInWithGoogleIdToken(token: string, nonce: string) {
  const c = await visitorClient()
  if (!c) throw new Error('Sign-in isn’t available right now.')
  const { error } = await c.auth.signInWithIdToken({ provider: 'google', token, nonce })
  if (error) throw new Error(/not enabled/i.test(error.message) ? 'Google sign-in isn’t switched on yet.' : error.message)
}

/** Sends the account confirmation email again. */
export async function resendConfirmation(email: string, captchaToken?: string) {
  const c = await visitorClient()
  if (!c) throw new Error('This isn’t available right now.')
  const { error } = await c.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + '/account' + location.search, captchaToken } })
  if (error) throw new Error(/rate|seconds/i.test(error.message) ? 'Please wait a minute before asking for another email.' : error.message)
}
