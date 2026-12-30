import { isDrive } from '@/lib/drive'
import type { ContentItem, Project } from '@/lib/types'

export const coverOf = (c: ContentItem) => c.cover_url || (['photo', 'ai-art', 'design'].includes(c.subtype || '') || isDrive(c.media_url) ? c.media_url : isDrive(c.embed_url) ? c.embed_url : null)
export const isVideo = (c: ContentItem) => c.subtype === 'video' || /youtu|vimeo|instagram\.com|drive\.google/.test(c.embed_url || '')
/** Shorts, Reels and anything saved with an upright shape */
export const isVertical = (c: ContentItem) => { const [w, h] = (c.media_aspect || '').split(/[/:x]/).map(Number); return w && h ? w < h : /\/shorts\/|instagram\.com\/reel/.test(c.embed_url || '') }

/** These two projects are parts of this site, so without a screenshot of their own they show the real pages. */
const OWN: Record<string, string> = { 'shloimys-toolbox': '/home/toolbox.webp', 'shloimyeisenbach-com': '/home/site.webp' }
export const projectCover = (p: Project) => p.cover_url || p.gallery[0] || OWN[p.slug] || null
