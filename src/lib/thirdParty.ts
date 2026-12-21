/**
 * Optional outside analytics, switched on in Admin → Site settings → Analytics:
 * - Microsoft Clarity: session recordings, heatmaps, rage/dead clicks. Free.
 * - Google Analytics 4: traffic, sources, countries, pages. Free.
 *
 * Never loads for the site owner (admin sign-in marks the device), for visitors with Do Not Track or
 * Global Privacy Control, in local development, or on /admin and /account. What visitors type or make
 * in the tools, the contact form and their account is masked from Clarity recordings (data-clarity-mask).
 */
const isNoTrack = () => { try { return localStorage.getItem('se:notrack') === '1' } catch { return false } }

export interface AnalyticsIds { clarity_id?: string; ga_id?: string }

type Fn = ((...args: unknown[]) => void) & { q?: unknown[] }
type W = Window & { clarity?: Fn; dataLayer?: unknown[]; gtag?: Fn }

export const validClarityId = (id?: string | null) => !!id && /^[a-z0-9]{6,20}$/i.test(id.trim())
export const validGaId = (id?: string | null) => !!id && /^G-[A-Z0-9]{4,20}$/i.test(id.trim())

/** Pages that are never recorded or counted. */
export const privatePath = (p: string) => p.startsWith('/admin') || p.startsWith('/account')

function allowed() {
  try {
    if (import.meta.env.DEV) return false
    if (isNoTrack()) return false
    const n = navigator as Navigator & { globalPrivacyControl?: boolean }
    return !(n.doNotTrack === '1' || n.globalPrivacyControl === true)
  } catch { return false }
}

function addScript(src: string) {
  const s = document.createElement('script')
  s.async = true; s.src = src
  document.head.appendChild(s)
}

let clarityOn = false, gaId: string | null = null, recording = true

/** Starts whichever services have an ID. Safe to call again; each loads once. */
export function startAnalytics(ids: AnalyticsIds | undefined) {
  if (!ids || !allowed() || privatePath(location.pathname)) return
  const w = window as W
  if (!clarityOn && validClarityId(ids.clarity_id)) {
    clarityOn = true
    // Same queue the official snippet sets up, so calls made before the script arrives aren't lost
    w.clarity = w.clarity || Object.assign((...a: unknown[]) => { (w.clarity!.q = w.clarity!.q || []).push(a) }, {})
    addScript(`https://www.clarity.ms/tag/${ids.clarity_id!.trim()}`)
  }
  if (!gaId && validGaId(ids.ga_id)) {
    gaId = ids.ga_id!.trim().toUpperCase()
    w.dataLayer = w.dataLayer || []
    // gtag must push the arguments object itself, exactly like Google's snippet
    w.gtag = function () { w.dataLayer!.push(arguments) } as Fn // eslint-disable-line prefer-rest-params
    w.gtag('js', new Date())
    w.gtag('config', gaId, { send_page_view: false }) // page views are sent on each route change below
    addScript(`https://www.googletagmanager.com/gtag/js?id=${gaId}`)
  }
}

/** Call on every route change: counts the page in Google Analytics, and pauses Clarity on private pages. */
export function analyticsPage(path: string) {
  const w = window as W
  const priv = privatePath(path)
  if (clarityOn && w.clarity) {
    if (priv && recording) { w.clarity('stop'); recording = false }
    else if (!priv && !recording) { w.clarity('start'); recording = true }
  }
  if (gaId && w.gtag && !priv) {
    // wait a moment so the page has set its own title
    setTimeout(() => w.gtag?.('event', 'page_view', { page_location: location.href, page_path: path, page_title: document.title }), 150)
  }
}

/** Mirrors the site's own events (downloads, shares, plays...) so they can be filtered on in both services. */
export function analyticsEvent(kind: string, label?: string) {
  const w = window as W
  if (privatePath(location.pathname)) return
  if (clarityOn && w.clarity) w.clarity('event', kind)
  if (gaId && w.gtag) w.gtag('event', kind, label ? { label: label.slice(0, 100) } : {})
}
