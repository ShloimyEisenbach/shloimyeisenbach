/**
 * Directions links for an address, or the exact Waze / Google Maps links someone pasted.
 * Pasted links also arrive inside shared creations, so only real Waze and Google Maps addresses are ever used.
 */
export type MapApp = 'waze' | 'google'

const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/

function isMapLink(app: MapApp, u: URL) {
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
  const h = u.hostname.toLowerCase()
  if (app === 'waze') return ['waze.com', 'www.waze.com', 'ul.waze.com'].includes(h) && (u.pathname.length > 1 || !!u.search)
  if (h === 'maps.app.goo.gl') return u.pathname.length > 1
  if (h === 'goo.gl') return u.pathname.startsWith('/maps/')
  if (!GOOGLE_HOST.test(h)) return false
  return h.startsWith('maps.') || /^\/maps(?:\/|$)/.test(u.pathname)
}

/** The map link inside whatever was pasted (apps often share a sentence with the link in it), or null. */
export function findMapLink(app: MapApp, text: unknown): string | null {
  if (typeof text !== 'string') return null
  for (const m of text.match(/(?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}[/?]\S*/gi) ?? []) {
    try {
      const u = new URL(m.replace(/^(?:https?:\/\/)?/i, 'https://'))
      if (isMapLink(app, u)) return u.href
    } catch { /* not a link */ }
  }
  return null
}

export interface Place { address?: string; waze?: string; maps?: string }

/** The address on one line, for searches and descriptions. */
export const addressLine = (a: unknown) => (typeof a === 'string' ? a.split(/\n+/).map((x) => x.trim().replace(/,$/, '')).filter(Boolean).join(', ') : '')

/** Links for the two buttons. A pasted link wins; otherwise the app searches for the address. */
export function directions(p: Place): { waze: string | null; google: string | null } {
  const q = encodeURIComponent(addressLine(p.address))
  return {
    waze: findMapLink('waze', p.waze) ?? (q ? `https://waze.com/ul?q=${q}&navigate=yes` : null),
    google: findMapLink('google', p.maps) ?? (q ? `https://www.google.com/maps/search/?api=1&query=${q}` : null),
  }
}
