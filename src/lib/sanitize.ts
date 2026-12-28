import DOMPurify from 'dompurify'
import { drivePreview, imageUrl } from './drive'
import { instagramEmbedUrl, isInstagramEmbedSrc } from './instagram'

const ALLOWED_IFRAME_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'open.spotify.com', 'w.soundcloud.com', 'drive.google.com']

let hooked = false
function hook() {
  if (hooked) return
  hooked = true
  DOMPurify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'iframe') {
      const src = (node as Element).getAttribute('src') || ''
      try {
        const u = new URL(src)
        // Instagram is allowed only for its own player pages (/p|reel|tv/CODE/embed/)
        const ok = u.protocol === 'https:' && (ALLOWED_IFRAME_HOSTS.includes(u.hostname) || isInstagramEmbedSrc(src))
        if (!ok) node.parentNode?.removeChild(node)
      } catch { node.parentNode?.removeChild(node) }
    }
  })
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG') { const s = node.getAttribute('src'); const r = imageUrl(s); if (r && r !== s) node.setAttribute('src', r); node.setAttribute('loading', 'lazy') }
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || ''
      if (/^https?:/i.test(href)) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer') }
    }
  })
}

/** Sanitize rich text before rendering. Only trusted embed hosts survive. */
export function sanitizeHtml(html: string): string {
  hook()
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'target', 'loading', 'scrolling'],
    FORBID_TAGS: ['style', 'script', 'form', 'input', 'object', 'embed'],
    FORBID_ATTR: ['style', 'onerror', 'onload'],
  })
}

export const ALLOWED_EMBED_HOSTS = ALLOWED_IFRAME_HOSTS

/** Turn a YouTube/Vimeo/Instagram/Spotify/SoundCloud share URL into a safe embed URL, or null. */
export function toEmbedUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const drive = drivePreview(raw)
  if (drive) return drive
  const ig = instagramEmbedUrl(raw)
  if (ig) return ig
  try {
    const u = new URL(raw)
    if (u.hostname.includes('youtu')) {
      const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').pop()
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop()
      return id ? `https://player.vimeo.com/video/${encodeURIComponent(id)}` : null
    }
    if (u.hostname === 'open.spotify.com') return `https://open.spotify.com/embed${u.pathname}`
    if (u.hostname.includes('soundcloud.com')) return `https://w.soundcloud.com/player/?url=${encodeURIComponent(raw)}`
    if (ALLOWED_IFRAME_HOSTS.includes(u.hostname)) return raw
  } catch { /* ignore */ }
  return null
}
