import { supabase, MEDIA_BUCKET } from '@/lib/supabase'
import { clearBundleCache } from '@/lib/site'

export const db = () => {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  return supabase
}

export async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  clearBundleCache()
  return data
}

export interface MediaAsset { id: string; path: string; url: string; mime: string; size_bytes: number; width: number | null; height: number | null; alt: string; folder: string; created_at: string }

const MAX_BYTES = 10 * 1024 * 1024
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'video/mp4', 'video/webm']

/** Resize to at most 2400px and re-encode as WebP. GIFs keep their animation; small files are left alone. */
async function optimize(file: File): Promise<{ blob: Blob; mime: string; width: number | null; height: number | null; ext: string }> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
    return { blob: file, mime: file.type, width: null, height: null, ext }
  }
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/webp', 0.85))
  return blob.size < file.size || scale < 1 ? { blob, mime: 'image/webp', width: w, height: h, ext: 'webp' } : { blob: file, mime: file.type, width: bmp.width, height: bmp.height, ext: file.name.split('.').pop()!.toLowerCase() }
}

export async function uploadMedia(file: File, folder = 'general', alt = ''): Promise<MediaAsset> {
  if (!OK_TYPES.includes(file.type)) throw new Error(`${file.name}: this file type isn’t allowed. Use images, PDF, MP3/M4A/OGG or short MP4/WebM clips — embed longer videos from YouTube or Vimeo instead.`)
  const o = await optimize(file)
  if (o.blob.size > MAX_BYTES) throw new Error(`${file.name} is ${(o.blob.size / 1048576).toFixed(1)} MB after optimizing. The limit is 10 MB.`)
  const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'file'
  const path = `${folder}/${Date.now().toString(36)}-${base}.${o.ext}`
  const s = db()
  const up = await s.storage.from(MEDIA_BUCKET).upload(path, o.blob, { contentType: o.mime, cacheControl: '31536000', upsert: false })
  if (up.error) throw new Error(up.error.message)
  const url = s.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl
  const { data, error } = await s.from('media_assets').insert({ path, url, mime: o.mime, size_bytes: o.blob.size, width: o.width, height: o.height, alt, folder }).select().single()
  if (error) { await s.storage.from(MEDIA_BUCKET).remove([path]); throw new Error(error.message) }
  return data as MediaAsset
}

export async function deleteMedia(a: MediaAsset) {
  const s = db()
  const r = await s.storage.from(MEDIA_BUCKET).remove([a.path])
  if (r.error) throw new Error(r.error.message)
  await must(s.from('media_assets').delete().eq('id', a.id))
}

export const fmtBytes = (b: number) => b > 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'
