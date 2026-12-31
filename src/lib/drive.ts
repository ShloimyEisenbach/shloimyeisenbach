/**
 * Google Drive links as free media hosting. Works for files shared as "Anyone with the link".
 * Images are served through Google's image CDN; videos, audio and documents use Drive's own player.
 */
export function driveId(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (!/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/.test(u.hostname)) return null
    const m = u.pathname.match(/\/d\/([\w-]{10,})/)
    if (m) return m[1]
    const id = u.searchParams.get('id')
    return id && /^[\w-]{10,}$/.test(id) ? id : null
  } catch { return null }
}

export const isDrive = (url: string | null | undefined) => driveId(url) !== null

/** A URL an <img> can load. Non-Drive URLs pass through unchanged. */
export function imageUrl(url: string | null | undefined, width = 2000): string | null {
  if (!url) return null
  const id = driveId(url)
  return id ? `https://lh3.googleusercontent.com/d/${id}=w${width}` : url
}

/** YouTube's still picture of a video: the video's id, or null for any other address. */
const youtubeStill = (url: string) => /^https:\/\/(?:i\.ytimg|img\.youtube)\.com\/vi\/([\w-]{11})\//.exec(url)?.[1] ?? null

/** Covers kept on YouTube or Drive come through this site's own address (functions/api/cover.ts): kept close to the visitor, and readable by the 3D scenes. */
export function coverUrl(url: string | null | undefined, width: 640 | 1600 = 1600): string | null {
  if (!url) return null
  const d = driveId(url), y = youtubeStill(url)
  return d ? `/api/cover?d=${d}&w=${width}` : y ? `/api/cover?y=${y}&w=${width}` : url
}

/** Drive's embeddable player (video, audio, PDF and other documents). */
export function drivePreview(url: string | null | undefined): string | null {
  const id = driveId(url)
  return id ? `https://drive.google.com/file/d/${id}/preview` : null
}

/** Direct file stream for a publicly shared Drive file, so the site can use its own video player. */
export function driveStream(url: string | null | undefined): string | null {
  const id = driveId(url)
  return id ? `https://drive.usercontent.google.com/download?id=${id}&export=download` : null
}
