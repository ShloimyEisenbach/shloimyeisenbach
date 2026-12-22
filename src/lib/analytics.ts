/**
 * Anonymous analytics.
 * - track(): daily totals per tool/page (no personal data at all).
 * - logEvent(): the visitor report — a random id per browser tab visit, the pages it views and
 *   what it does. Location is added by Cloudflare on the server; no names, IPs or cookies.
 * Respects Do Not Track / Global Privacy Control, and never counts the site owner (admin).
 */
import { TOOL_TITLES } from '@/tools/slugs'
import { analyticsEvent } from './thirdParty'

/** Name of the tool on the current page (never anything the visitor typed). */
export function currentToolName() {
  const slug = location.pathname.match(/^\/tools\/([^/]+)/)?.[1] as keyof typeof TOOL_TITLES | undefined
  if (location.pathname.startsWith('/simcha')) return 'Simcha Studio'
  return (slug && TOOL_TITLES[slug]) || 'File'
}

const sent = new Set<string>()
export function track(kind: 'tool' | 'page', key: string) {
  const k = kind + ':' + key
  if (sent.has(k) || import.meta.env.DEV) return
  try { if (sessionStorage.getItem('t:' + k)) return; sessionStorage.setItem('t:' + k, '1') } catch { /* */ }
  sent.add(k)
  const body = JSON.stringify({ kind, key })
  if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }))
  else fetch('/api/track', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {})
}

type Kind = 'page' | 'tool' | 'download' | 'share' | 'play' | 'link' | 'contact' | 'save'
interface Ev { k: Kind; p: string; l?: string }

function optedOut() {
  try {
    if (import.meta.env.DEV) return true
    if (location.pathname.startsWith('/admin')) return true
    if (localStorage.getItem('se:notrack') === '1') return true
    const n = navigator as Navigator & { globalPrivacyControl?: boolean }
    return n.doNotTrack === '1' || n.globalPrivacyControl === true
  } catch { return true }
}

/** A signed-in visitor's token (checked by the server), so their visits show on their account in the admin. */
function visitorToken(): string | null {
  try {
    const raw = sessionStorage.getItem('se-visitor-auth') ?? localStorage.getItem('se-visitor-auth')
    const s = raw ? (JSON.parse(raw) as { access_token?: string; expires_at?: number }) : null
    return s?.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now()) ? s.access_token : null
  } catch { return null }
}

function visitId() {
  try {
    let id = sessionStorage.getItem('se:vid')
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem('se:vid', id) }
    return id
  } catch { return null }
}

let queue: Ev[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let first = true

function flush(beacon = false) {
  if (timer) { clearTimeout(timer); timer = null }
  if (!queue.length) return
  const v = visitId(); if (!v) { queue = []; return }
  const payload: Record<string, unknown> = { v, e: queue.splice(0, 25) }
  const t = visitorToken(); if (t) payload.t = t
  if (first) {
    first = false
    payload.r = document.referrer || ''
    payload.u = new URLSearchParams(location.search).get('utm_source') || ''
  }
  const body = JSON.stringify(payload)
  if (beacon && navigator.sendBeacon) navigator.sendBeacon('/api/collect', new Blob([body], { type: 'application/json' }))
  else fetch('/api/collect', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {})
  if (queue.length) flush(beacon)
}

export function logEvent(k: Kind, label?: string, path = location.pathname) {
  if (optedOut()) return
  if (k !== 'page') analyticsEvent(k, label)
  queue.push({ k, p: path, l: label?.slice(0, 160) })
  if (k === 'page' && first) return flush()
  if (queue.length >= 10) return flush()
  if (!timer) timer = setTimeout(() => flush(), 4000)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true) })
  addEventListener('pagehide', () => flush(true))
}

export const setNoTrack = (on: boolean) => { try { on ? localStorage.setItem('se:notrack', '1') : localStorage.removeItem('se:notrack') } catch { /* */ } }
export const isNoTrack = () => { try { return localStorage.getItem('se:notrack') === '1' } catch { return false } }

/** True when a visitor sign-in is stored for this tab or device (cheap check, no sign-in library needed). */
export function hasVisitorSession() {
  try {
    const raw = sessionStorage.getItem('se-visitor-auth') ?? localStorage.getItem('se-visitor-auth')
    const s = raw ? (JSON.parse(raw) as { expires_at?: number; refresh_token?: string }) : null
    return !!s?.refresh_token
  } catch { return false }
}
