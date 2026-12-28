/**
 * Reading Instagram links (no browser code, so the server uses it too).
 * Instagram posts and Reels play in Instagram's own player (an iframe from www.instagram.com).
 * Instagram doesn't share captions or titles with other sites, so titles and keywords are typed in admin.
 */

export interface InstagramRef { kind: 'p' | 'reel' | 'tv'; code: string }

const CODE = /^[\w-]{5,40}$/

/** Reads a public post, Reel or IGTV link (share links, /username/reel/…, and embed links all work). */
export function instagramRef(raw: string | null | undefined): InstagramRef | null {
  if (!raw) return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    const host = u.hostname.replace(/^(www|m)\./, '')
    if (host !== 'instagram.com' && host !== 'instagr.am') return null
    const parts = u.pathname.split('/').filter(Boolean)
    // /p/CODE, /reel/CODE, /reels/CODE, /tv/CODE, and /username/p/CODE or /username/reel/CODE
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i].toLowerCase()
      const kind = k === 'reels' ? 'reel' : k
      if ((kind === 'p' || kind === 'reel' || kind === 'tv') && CODE.test(parts[i + 1])) return { kind, code: parts[i + 1] }
    }
  } catch { /* not a link */ }
  return null
}

export const isInstagram = (raw: string | null | undefined) => !!instagramRef(raw)

/** The address of Instagram's player for a post (without its caption: your own title is shown instead). */
export function instagramEmbedUrl(raw: string | null | undefined): string | null {
  const r = instagramRef(raw)
  return r ? `https://www.instagram.com/${r.kind}/${r.code}/embed/` : null
}

/** The clean public link to the post. */
export function instagramPermalink(raw: string | null | undefined): string | null {
  const r = instagramRef(raw)
  return r ? `https://www.instagram.com/${r.kind}/${r.code}/` : null
}

/** Only Instagram's own player pages are allowed as iframes. */
export function isInstagramEmbedSrc(src: string): boolean {
  try {
    const u = new URL(src)
    return u.protocol === 'https:' && u.hostname === 'www.instagram.com' && /^\/(p|reel|tv)\/[\w-]{5,40}\/embed\/?(captioned\/?)?$/.test(u.pathname)
  } catch { return false }
}

/** A good starting height before Instagram reports the real one: header + media + footer. */
export function instagramStartHeight(raw: string | null | undefined, width: number) {
  const r = instagramRef(raw)
  const media = r?.kind === 'reel' || r?.kind === 'tv' ? width * 16 / 9 : width * 5 / 4
  return Math.round(media + 190)
}
