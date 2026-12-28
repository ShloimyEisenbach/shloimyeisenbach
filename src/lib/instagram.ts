export * from './instagram-url'

let listening = false
/**
 * Instagram's player tells its page how tall it wants to be. Size every Instagram iframe on the page
 * to fit, so nothing is cut off and there's no empty space (articles, project pages, the studio).
 */
export function listenInstagramHeights() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://www.instagram.com') return
    let data: unknown = e.data
    if (typeof data === 'string') { try { data = JSON.parse(data) } catch { return } }
    const d = data as { type?: string; details?: { height?: number } }
    const h = d?.type === 'MEASURE' ? Number(d.details?.height) : NaN
    if (!Number.isFinite(h) || h < 100 || h > 4000) return
    for (const f of document.querySelectorAll<HTMLIFrameElement>('iframe[src^="https://www.instagram.com/"]')) {
      if (f.contentWindow === e.source) { f.style.height = `${Math.ceil(h)}px`; f.dataset.measured = '1' }
    }
  })
}
