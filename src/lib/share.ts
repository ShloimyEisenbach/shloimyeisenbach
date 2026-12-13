import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'

/** Small creations are shared entirely inside the URL fragment — the fragment is never sent to any server. */
export function encodeShare(data: unknown): string {
  return compressToEncodedURIComponent(JSON.stringify(data))
}
export function decodeShare<T>(s: string | null | undefined): T | null {
  if (!s) return null
  try { const j = decompressFromEncodedURIComponent(s); return j ? (JSON.parse(j) as T) : null } catch { return null }
}
export function shareUrl(path: string, data: unknown) {
  return `${location.origin}${path}#d=${encodeShare(data)}`
}
export function readHashData<T>(): T | null {
  const m = location.hash.match(/[#&]d=([^&]+)/)
  return decodeShare<T>(m?.[1])
}
export const MAX_SHARE_URL = 6000
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export async function nativeShare(title: string, url: string) {
  if (navigator.share) { try { await navigator.share({ title, url }); return true } catch { return false } }
  await navigator.clipboard.writeText(url)
  return false
}
